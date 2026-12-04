import { TurnEvaluationResult, TurnSpec, WordGrade, WordGradeStatus } from '@/quranai/types';

export const DEFAULT_BLANK_ID = 1024;
export const VOCAB_ARRAY_SIZE = 1025;

const DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const HAMZA_VARIANTS_REGEX = /[أإآٱءؤئ]/g;

const ACTIVE_VOWELS = new Set([
  '\u064E', // Fatha
  '\u064F', // Damma
  '\u0650', // Kasra
  '\u064B', // Fathatan
  '\u064C', // Dammatan
  '\u064D', // Kasratan
]);

const SHADDAH = '\u0651';
const SUKOON = '\u0652';

export interface VocabBundle {
  vocabMap: Record<string, number>;
  ctcTokens: string[];
  blankId: number;
}

export function parseVocabBundle(raw: unknown): VocabBundle {
  const ctcTokens = new Array<string>(VOCAB_ARRAY_SIZE).fill('');
  const vocabMap: Record<string, number> = {};

  if (Array.isArray(raw)) {
    const limit = Math.min(raw.length, VOCAB_ARRAY_SIZE);
    for (let id = 0; id < limit; id += 1) {
      const piece = String(raw[id] ?? '');
      ctcTokens[id] = piece;
      if (piece) vocabMap[piece] = id;
    }
    return { vocabMap, ctcTokens, blankId: vocabMap['<blk>'] ?? DEFAULT_BLANK_ID };
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.tokens)) {
      return parseVocabBundle(obj.tokens);
    }
    Object.entries(obj).forEach(([k, v]) => {
      if (typeof v === 'number' && v >= 0 && v < VOCAB_ARRAY_SIZE) {
        ctcTokens[v] = k;
        vocabMap[k] = v;
      } else if (typeof v === 'string') {
        const id = Number(k);
        if (Number.isInteger(id) && id >= 0 && id < VOCAB_ARRAY_SIZE) {
          ctcTokens[id] = v;
          vocabMap[v] = id;
        }
      }
    });
  }

  return { vocabMap, ctcTokens, blankId: vocabMap['<blk>'] ?? DEFAULT_BLANK_ID };
}

export function buildNoSpeechResult(
  surah: number,
  ayah: number,
  turn: TurnSpec,
): TurnEvaluationResult {
  const wordGrades: WordGrade[] = turn.uthmaniWords.map((uthmani, idx) => ({
    wordIndexInTurn: idx,
    mushafWordPosition: turn.wordStartIdx + idx + 1,
    uthmaniWord: uthmani,
    normalizedWord: turn.normalizedWords[idx] ?? uthmani,
    status: WordGradeStatus.MISSING,
    tokenConfidence: 0,
    matchedHypWord: null,
  }));

  return {
    surah,
    ayah,
    turnIndex: turn.turnIndex,
    totalTurns: turn.totalTurns,
    scorePercent: 0,
    wordAccuracy: 0,
    tashkeelAccuracy: 0,
    confidenceScore: 0,
    passed: false,
    noSpeechDetected: true,
    decodedTranscript: '',
    wordGrades,
  };
}

export interface DecodedWordsWithConfidences {
  words: string[];
  wordConfidences: Float32Array;
}

export function greedyCtcDecodeWithConfidences(
  logprobs: Float32Array[],
  vocab: string[],
  blankId = DEFAULT_BLANK_ID,
): DecodedWordsWithConfidences {
  if (!logprobs.length) return { words: [], wordConfidences: new Float32Array(0) };

  const words: string[] = [];
  const confs: number[] = [];
  let curText = '';
  let curProbSum = 0;
  let curTokenCount = 0;
  let prevId = -1;

  const flushWord = () => {
    const trimmed = curText.trim();
    if (trimmed.length > 0) {
      const parts = trimmed.split(/\s+/).filter(Boolean);
      const meanConf = curTokenCount > 0 ? curProbSum / curTokenCount : 0;
      for (let p = 0; p < parts.length; p += 1) {
        words.push(parts[p]);
        confs.push(Math.max(0, Math.min(1, meanConf)));
      }
    }
    curText = '';
    curProbSum = 0;
    curTokenCount = 0;
  };

  for (let t = 0; t < logprobs.length; t += 1) {
    const frame = logprobs[t];
    if (!frame || frame.length === 0) continue;
    let bestId = 0;
    let bestVal = frame[0];
    for (let c = 1; c < frame.length; c += 1) {
      if (frame[c] > bestVal) {
        bestVal = frame[c];
        bestId = c;
      }
    }
    if (bestId !== prevId) {
      if (bestId !== blankId && bestId >= 0 && bestId < vocab.length) {
        const piece = vocab[bestId] ?? '';
        const prob = Math.exp(Math.max(-30, Math.min(0, bestVal)));
        if (piece.includes('\u2581')) {
          const splitParts = piece.split('\u2581');
          // Prefix before the first word-boundary marker belongs to the ongoing word
          if (splitParts[0]) {
            curText += splitParts[0];
            curProbSum += prob;
            curTokenCount += 1;
          }
          for (let sIdx = 1; sIdx < splitParts.length; sIdx += 1) {
            flushWord();
            if (splitParts[sIdx]) {
              curText += splitParts[sIdx];
              curProbSum += prob;
              curTokenCount += 1;
            }
          }
        } else {
          curText += piece;
          curProbSum += prob;
          curTokenCount += 1;
        }
      }
      prevId = bestId;
    }
  }
  flushWord();

  return { words, wordConfidences: Float32Array.from(confs) };
}

export function greedyCtcDecode(
  logprobs: Float32Array[],
  vocab: string[],
  blankId = DEFAULT_BLANK_ID,
): string[] {
  return greedyCtcDecodeWithConfidences(logprobs, vocab, blankId).words;
}

export function phoneticRasm(word: string): string {
  if (!word) return '';
  const noMarks = word
    .replace(DIACRITICS_REGEX, '')
    .replace(/ـ/g, '')
    .replace(HAMZA_VARIANTS_REGEX, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ا/g, '');
  let res = '';
  for (let i = 0; i < noMarks.length; i += 1) {
    const code = noMarks.charCodeAt(i);
    if (code >= 0x0621 && code <= 0x064a) {
      res += noMarks[i];
    }
  }
  return res;
}

export function levenshteinDistance(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  let prev = new Int32Array(m + 1);
  let curr = new Int32Array(m + 1);
  for (let j = 0; j <= m; j += 1) prev[j] = j;

  for (let i = 1; i <= n; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[m];
}

export function similarityRatio(a: string, b: string): number {
  if (a === b) return 1.0;
  if (!a || !b) return 0.0;
  const dist = levenshteinDistance(a, b);
  const maxLen = Math.max(a.length, b.length);
  return Math.max(0.0, Math.min(1.0, 1.0 - dist / maxLen));
}

/**
 * Handles Uthmani Silat Ha al-Kinayah (`لَّهُۥ` -> `لَّهُو`, `بِهِۦ` -> `بِهِي`) where
 * teacher JSONs expand small-waw (`ۥ`) / small-ya (`ۦ`) into trailing `و` / `ي`, while ASR
 * outputs standard Arabic `لَهُ` / `بِهِ`. Never strips standalone 2-letter `هُوَ` / `هِيَ`.
 */
function stripTrailingSilatHa(rasm: string): string {
  if (rasm.length >= 3 && (rasm.endsWith('هو') || rasm.endsWith('هي'))) {
    return rasm.slice(0, -1);
  }
  return rasm;
}

export function matchesPhoneticRasm(
  hypWord: string,
  refNormWord: string,
  qariOnnxWord = refNormWord,
): boolean {
  const hr = phoneticRasm(hypWord);
  const rr = phoneticRasm(refNormWord);
  const qr = phoneticRasm(qariOnnxWord || refNormWord);

  if (!hr && !rr) return true;
  if (!hr || !rr) return false;
  if (hr === rr || hr === qr) return true;

  // Accept Uthmani Silat Ha al-Kinayah orthographic expansion (`لَّهُو` <-> `لَهُ`, `بَعْدِهِي` <-> `بَعدِهِ`)
  const hrSilat = stripTrailingSilatHa(hr);
  const rrSilat = stripTrailingSilatHa(rr);
  const qrSilat = stripTrailingSilatHa(qr);
  if (hrSilat === rrSilat || hrSilat === qrSilat) return true;

  if (rr.length >= 5) {
    const simRef = similarityRatio(rr, hr);
    const simQari = similarityRatio(qr, hr);
    if (Math.max(simRef, simQari) >= 0.88) {
      return true;
    }
  }
  return false;
}

function extractFinalActiveVowel(word: string): string | null {
  for (let i = word.length - 1; i >= 0; i -= 1) {
    const ch = word[i];
    if (ch === SHADDAH || ch === SUKOON) continue;
    if (ACTIVE_VOWELS.has(ch)) return ch;
    const code = ch.charCodeAt(0);
    if (code >= 0x0621 && code <= 0x064a) {
      if (ch === 'ا' || ch === 'و' || ch === 'ي' || ch === 'ى') {
        continue;
      }
      return null;
    }
  }
  return null;
}

function extractConsonantVowelSequence(word: string): Array<[string, string | null]> {
  const result: Array<[string, string | null]> = [];
  let currentConsonant: string | null = null;
  let currentVowel: string | null = null;

  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i];
    let normCh = ch;
    if (HAMZA_VARIANTS_REGEX.test(ch)) {
      normCh = 'ا';
      HAMZA_VARIANTS_REGEX.lastIndex = 0;
    } else if (ch === 'ى') {
      normCh = 'ي';
    } else if (ch === 'ة') {
      normCh = 'ه';
    }

    const code = normCh.charCodeAt(0);
    if (code >= 0x0621 && code <= 0x064a) {
      if (currentConsonant !== null && currentConsonant !== 'ا') {
        result.push([currentConsonant, currentVowel]);
      }
      currentConsonant = normCh;
      currentVowel = null;
    } else if (ACTIVE_VOWELS.has(ch)) {
      currentVowel = ch;
    }
  }

  if (currentConsonant !== null && currentConsonant !== 'ا') {
    result.push([currentConsonant, currentVowel]);
  }
  return result;
}

function vowelsCompatible(v1: string, v2: string, allowTanweenRelaxation = false): boolean {
  if (v1 === v2) return true;
  // Madd al-Iwad / Waqf relaxation: Fathatan (ً) <-> Fatha (َ) before alef (e.g. كُفُوًا <-> كُفُوَا),
  // and on the final word of a turn, tanween (ٌ / ٍ / ً) <-> corresponding short vowel (ُ / ِ / َ).
  if ((v1 === '\u064B' && v2 === '\u064E') || (v1 === '\u064E' && v2 === '\u064B')) return true;
  if (allowTanweenRelaxation) {
    if ((v1 === '\u064C' && v2 === '\u064F') || (v1 === '\u064F' && v2 === '\u064C')) return true;
    if ((v1 === '\u064D' && v2 === '\u0650') || (v1 === '\u0650' && v2 === '\u064D')) return true;
  }
  return false;
}

function hasExplicitVowelConflict(
  hypWord: string,
  targetWord: string,
  isFinalWordInTurn = false,
): boolean {
  const hypFinal = extractFinalActiveVowel(hypWord);
  const targetFinal = extractFinalActiveVowel(targetWord);
  if (
    hypFinal !== null &&
    targetFinal !== null &&
    !vowelsCompatible(hypFinal, targetFinal, isFinalWordInTurn)
  ) {
    return true;
  }

  const hypPairs = extractConsonantVowelSequence(hypWord);
  const targetPairs = extractConsonantVowelSequence(targetWord);
  if (hypPairs.length === 0 || targetPairs.length === 0) return false;

  if (hypPairs.length === targetPairs.length) {
    for (let i = 0; i < hypPairs.length; i += 1) {
      const [hCons, hVowel] = hypPairs[i];
      const [tCons, tVowel] = targetPairs[i];
      const isLastPair = i === hypPairs.length - 1;
      if (
        hCons === tCons &&
        hVowel !== null &&
        tVowel !== null &&
        !vowelsCompatible(hVowel, tVowel, isFinalWordInTurn && isLastPair)
      ) {
        return true;
      }
    }
  } else {
    let tIdx = 0;
    for (let i = 0; i < hypPairs.length; i += 1) {
      const [hCons, hVowel] = hypPairs[i];
      while (tIdx < targetPairs.length && targetPairs[tIdx][0] !== hCons) {
        tIdx += 1;
      }
      if (tIdx < targetPairs.length) {
        const tVowel = targetPairs[tIdx][1];
        const isLastPair = i === hypPairs.length - 1 && tIdx === targetPairs.length - 1;
        if (
          hVowel !== null &&
          tVowel !== null &&
          !vowelsCompatible(hVowel, tVowel, isFinalWordInTurn && isLastPair)
        ) {
          return true;
        }
        tIdx += 1;
      }
    }
  }
  return false;
}

export function findTashkeelMismatch(
  hypWord: string,
  refNormWord: string,
  qariOnnxWord = refNormWord,
  isFinalWordInTurn = false,
): boolean {
  const effectiveQari = qariOnnxWord || refNormWord;
  return (
    hasExplicitVowelConflict(hypWord, refNormWord, isFinalWordInTurn) &&
    hasExplicitVowelConflict(hypWord, effectiveQari, isFinalWordInTurn)
  );
}

function alignReferenceToHypothesis(
  refNormWords: string[],
  qariOnnxWords: string[],
  hypWords: string[],
): number[] {
  const n = refNormWords.length;
  const m = hypWords.length;
  const result = new Array<number>(n).fill(-1);
  if (n === 0 || m === 0) return result;

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const choice: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));

  const gapPenalty = -0.35;
  for (let i = 1; i <= n; i += 1) {
    dp[i][0] = i * gapPenalty;
    choice[i][0] = 2;
  }
  for (let j = 1; j <= m; j += 1) {
    dp[0][j] = j * gapPenalty;
    choice[0][j] = 3;
  }

  for (let i = 1; i <= n; i += 1) {
    const refW = refNormWords[i - 1];
    const qariW = qariOnnxWords[i - 1] ?? refW;
    const rr = phoneticRasm(refW);
    const qr = phoneticRasm(qariW);

    for (let j = 1; j <= m; j += 1) {
      const hypW = hypWords[j - 1];
      const hr = phoneticRasm(hypW);
      const sim = Math.max(similarityRatio(rr, hr), similarityRatio(qr, hr));
      let pairGain = -0.25;
      if (matchesPhoneticRasm(hypW, refW, qariW)) {
        pairGain = 2.0 + sim;
      } else if (sim >= 0.45) {
        pairGain = 0.4 + sim;
      }

      const scorePair = dp[i - 1][j - 1] + pairGain;
      const scoreSkipRef = dp[i - 1][j] + gapPenalty;
      const scoreSkipHyp = dp[i][j - 1] + gapPenalty;

      if (scorePair >= scoreSkipRef && scorePair >= scoreSkipHyp) {
        dp[i][j] = scorePair;
        choice[i][j] = 1;
      } else if (scoreSkipRef >= scoreSkipHyp) {
        dp[i][j] = scoreSkipRef;
        choice[i][j] = 2;
      } else {
        dp[i][j] = scoreSkipHyp;
        choice[i][j] = 3;
      }
    }
  }

  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (choice[i][j] === 1) {
      const refW = refNormWords[i - 1];
      const qariW = qariOnnxWords[i - 1] ?? refW;
      const hypW = hypWords[j - 1];
      const sim = Math.max(
        similarityRatio(phoneticRasm(refW), phoneticRasm(hypW)),
        similarityRatio(phoneticRasm(qariW), phoneticRasm(hypW)),
      );
      if (matchesPhoneticRasm(hypW, refW, qariW) || sim >= 0.3 || n === m) {
        result[i - 1] = j - 1;
      }
      i -= 1;
      j -= 1;
    } else if (choice[i][j] === 2) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  return result;
}

export function computeSelectiveMonotonicTokenConfidences(
  turn: TurnSpec,
  logprobs: Float32Array[],
  vocab: string[],
): Float32Array {
  const nWords = turn.uthmaniWords.length;
  if (nWords === 0) return new Float32Array(0);
  if (!logprobs.length || !turn.tokenIds.length) {
    return new Float32Array(nWords);
  }

  const wordTokenGroups: number[][] = [];
  for (let i = 0; i < turn.tokenIds.length; i += 1) {
    const tid = turn.tokenIds[i];
    const tokStr = tid >= 0 && tid < vocab.length ? vocab[tid] : '';
    if (tokStr.startsWith('\u2581') || wordTokenGroups.length === 0) {
      wordTokenGroups.push([tid]);
    } else {
      wordTokenGroups[wordTokenGroups.length - 1].push(tid);
    }
  }

  const uniqueTids = Array.from(new Set(turn.tokenIds));
  const numFrames = logprobs.length;
  const posteriorsByTid = new Map<number, Float32Array>();

  uniqueTids.forEach((tid) => {
    const arr = new Float32Array(numFrames);
    for (let t = 0; t < numFrames; t += 1) {
      const frame = logprobs[t];
      const lp = tid >= 0 && tid < frame.length ? frame[tid] : -30;
      arr[t] = Math.exp(Math.max(-30, Math.min(0, lp)));
    }
    posteriorsByTid.set(tid, arr);
  });

  const confidences = new Float32Array(nWords);
  let curF = 0;
  const numGroups = wordTokenGroups.length;

  for (let wIdx = 0; wIdx < nWords; wIdx += 1) {
    const group =
      wIdx < numGroups ? wordTokenGroups[wIdx] : wordTokenGroups[wordTokenGroups.length - 1];
    if (!group || group.length === 0) {
      confidences[wIdx] = 0;
      continue;
    }

    const remainingWords = Math.max(1, nWords - wIdx);
    const windowLimit = Math.max(
      curF,
      Math.min(
        numFrames - 1,
        curF + Math.max(12, Math.floor(((numFrames - curF) * 2) / remainingWords)),
      ),
    );

    let tokenProbSum = 0;
    for (let g = 0; g < group.length; g += 1) {
      const post = posteriorsByTid.get(group[g]);
      if (!post) continue;
      let bestP = 0;
      let bestFrame = curF;
      const searchEnd = Math.min(numFrames - 1, Math.max(curF, windowLimit));
      for (let f = curF; f <= searchEnd; f += 1) {
        const p = post[f];
        if (p > bestP) {
          bestP = p;
          bestFrame = f;
        }
      }
      tokenProbSum += bestP;
      if (bestP >= 0.08 && bestFrame > curF) {
        curF = Math.min(numFrames - 1, bestFrame);
      }
    }
    confidences[wIdx] = Math.max(0, Math.min(1, tokenProbSum / group.length));
  }

  return confidences;
}

const GRADER_ISTIADHAH_RASMS = new Set(['عوذ', 'بلله', 'لله', 'من', 'لشيطن', 'لرجيم']);
const GRADER_BASMALAH_RASMS = new Set(['بسم', 'لله', 'لرحمن', 'لرحيم']);

function stripLeadingOpeningFormula(
  surah: number,
  ayah: number,
  hypWords: string[],
  hypConfs?: Float32Array,
): { words: string[]; confs?: Float32Array } {
  if (ayah !== 1 || hypWords.length < 3) {
    return { words: hypWords, confs: hypConfs };
  }
  let startIdx = 0;

  // 1. Optional Isti'adhah ("أعوذ بالله من الشيطان الرجيم")
  if (startIdx < hypWords.length && phoneticRasm(hypWords[startIdx]) === 'عوذ') {
    let idx = startIdx;
    let matched = 0;
    while (idx < hypWords.length && idx - startIdx < 5) {
      if (GRADER_ISTIADHAH_RASMS.has(phoneticRasm(hypWords[idx]))) {
        matched += 1;
        idx += 1;
      } else {
        break;
      }
    }
    if (matched >= 3 && idx < hypWords.length) {
      startIdx = idx;
    }
  }

  // 2. Optional Basmalah ("بسم الله الرحمن الرحيم") before Surah 2..114 Ayah 1
  if (surah !== 1 && startIdx < hypWords.length) {
    let idx = startIdx;
    let matched = 0;
    while (idx < hypWords.length && idx - startIdx < 4) {
      if (GRADER_BASMALAH_RASMS.has(phoneticRasm(hypWords[idx]))) {
        matched += 1;
        idx += 1;
      } else {
        break;
      }
    }
    if (matched >= 2 && idx < hypWords.length) {
      startIdx = idx;
    }
  }

  if (startIdx <= 0) return { words: hypWords, confs: hypConfs };
  return {
    words: hypWords.slice(startIdx),
    confs: hypConfs ? hypConfs.subarray(startIdx) : undefined,
  };
}

function matchesMergedTwoRefWords(
  hypWord: string,
  r1Norm: string,
  r1Qari: string,
  r2Norm: string,
  r2Qari: string,
): boolean {
  const hr = stripTrailingSilatHa(phoneticRasm(hypWord));
  if (hr.length < 3) return false;
  const r1 = phoneticRasm(r1Norm);
  const r2 = stripTrailingSilatHa(phoneticRasm(r2Norm));
  const q1 = phoneticRasm(r1Qari || r1Norm);
  const q2 = stripTrailingSilatHa(phoneticRasm(r2Qari || r2Norm));
  if (hr === r1 + r2 || hr === q1 + q2) return true;

  // Idgham Bila Ghunnah across word boundary (e.g. يَكُن لَّهُ -> يَكُلَّهُ, مِن رَّبِّ -> مِرَّبِّ)
  if (r1.endsWith('ن') && (r2.startsWith('ل') || r2.startsWith('ر'))) {
    const idghamRasm = r1.slice(0, -1) + r2;
    if (hr === idghamRasm) return true;
  }
  return false;
}

/**
 * Normalizes Wasl/Idgham merged tokens (`مِنشَرِّ` -> `مِن`, `شَرِّ`; `يَكُلَّهُ` -> `يَكُن`, `لَهُ`)
 * and split BPE words (`ال` + `فَلَقِ` -> `الفَلَقِ`) before DP alignment so natural Tajweed
 * connected speech is graded accurately without false WORD_ERROR / MISSING penalties.
 */
function normalizeWaslAndSplitHypotheses(
  refNormWords: string[],
  qariOnnxWords: string[],
  hypWords: string[],
  hypConfs?: Float32Array,
): { words: string[]; confs?: Float32Array } {
  if (refNormWords.length === 0 || hypWords.length === 0) {
    return { words: hypWords, confs: hypConfs };
  }

  const outWords: string[] = [];
  const outConfs: number[] = [];
  let hIdx = 0;

  while (hIdx < hypWords.length) {
    const curHyp = hypWords[hIdx];
    const curConf = hypConfs ? hypConfs[hIdx] ?? 0.9 : 0.9;

    // 1. Check if two adjacent hypothesis tokens split a single reference word (e.g. `ال` + `فلق`)
    let mergedSplit = false;
    if (hIdx + 1 < hypWords.length) {
      const combined = curHyp + hypWords[hIdx + 1];
      const nextConf = hypConfs ? hypConfs[hIdx + 1] ?? curConf : curConf;
      const curAlreadyMatchesRef = refNormWords.some((rn, idx) =>
        matchesPhoneticRasm(curHyp, rn, qariOnnxWords[idx] ?? rn),
      );
      if (
        !curAlreadyMatchesRef &&
        refNormWords.some((rn, idx) => matchesPhoneticRasm(combined, rn, qariOnnxWords[idx] ?? rn))
      ) {
        outWords.push(combined);
        outConfs.push((curConf + nextConf) / 2);
        hIdx += 2;
        mergedSplit = true;
      }
    }
    if (mergedSplit) continue;

    // 2. Check if a single hypothesis token merged two adjacent reference words via Wasl/Idgham
    let splitMerged = false;
    const exactSingleMatch = refNormWords.some((rn, idx) =>
      matchesPhoneticRasm(curHyp, rn, qariOnnxWords[idx] ?? rn),
    );
    if (!exactSingleMatch && refNormWords.length >= 2) {
      for (let r = 0; r < refNormWords.length - 1; r += 1) {
        const r1 = refNormWords[r];
        const q1 = qariOnnxWords[r] ?? r1;
        const r2 = refNormWords[r + 1];
        const q2 = qariOnnxWords[r + 1] ?? r2;
        if (matchesMergedTwoRefWords(curHyp, r1, q1, r2, q2)) {
          outWords.push(q1, q2);
          outConfs.push(curConf, curConf);
          hIdx += 1;
          splitMerged = true;
          break;
        }
      }
    }
    if (splitMerged) continue;

    outWords.push(curHyp);
    outConfs.push(curConf);
    hIdx += 1;
  }

  return {
    words: outWords,
    confs: hypConfs ? Float32Array.from(outConfs) : undefined,
  };
}

export function gradeDecodedWords(
  surah: number,
  ayah: number,
  turn: TurnSpec,
  hypWords: string[],
  wordConfidences: Float32Array,
  passThresholdPercent = 65.0,
  minWordAccuracy = 0.65,
  decodedHypConfidences: Float32Array | undefined = undefined,
): TurnEvaluationResult {
  const nRef = turn.uthmaniWords.length;
  if (nRef === 0) {
    return {
      surah,
      ayah,
      turnIndex: turn.turnIndex,
      totalTurns: turn.totalTurns,
      scorePercent: 100.0,
      wordAccuracy: 1.0,
      tashkeelAccuracy: 1.0,
      confidenceScore: 1.0,
      passed: true,
      noSpeechDetected: false,
      decodedTranscript: hypWords.join(' '),
      wordGrades: [],
    };
  }

  const stripped = stripLeadingOpeningFormula(surah, ayah, hypWords, decodedHypConfidences);
  const normalizedHyp = normalizeWaslAndSplitHypotheses(
    turn.normalizedWords,
    turn.qariOnnxWords,
    stripped.words,
    stripped.confs,
  );
  const effectiveHypWords = normalizedHyp.words;
  const effectiveHypConfs = normalizedHyp.confs;

  const alignedHypIndices = alignReferenceToHypothesis(
    turn.normalizedWords,
    turn.qariOnnxWords,
    effectiveHypWords,
  );

  const wordGrades: WordGrade[] = [];
  let rasmCorrectCount = 0;
  let tashkeelCleanCount = 0;
  let effectiveConfSum = 0;

  for (let i = 0; i < nRef; i += 1) {
    const uthmani = turn.uthmaniWords[i];
    const refNorm = turn.normalizedWords[i] ?? uthmani;
    const qariWord = turn.qariOnnxWords[i] ?? refNorm;
    const tokenConf = Math.max(0, Math.min(1, wordConfidences[i] ?? 0));
    const hypIdx = alignedHypIndices[i];
    const isFinalWordInTurn = i === nRef - 1;

    if (hypIdx === -1) {
      effectiveConfSum += Math.min(tokenConf, 0.25);
      wordGrades.push({
        wordIndexInTurn: i,
        mushafWordPosition: turn.wordStartIdx + i + 1,
        uthmaniWord: uthmani,
        normalizedWord: refNorm,
        status: WordGradeStatus.MISSING,
        tokenConfidence: tokenConf,
        matchedHypWord: null,
      });
      continue;
    }

    const hypWord = effectiveHypWords[hypIdx];
    const alignedDecodedConf =
      effectiveHypConfs && hypIdx < effectiveHypConfs.length
        ? Math.max(0, Math.min(1, effectiveHypConfs[hypIdx]))
        : tokenConf;
    const rasmOk = matchesPhoneticRasm(hypWord, refNorm, qariWord);
    if (!rasmOk) {
      effectiveConfSum += Math.min(tokenConf, 0.25);
      wordGrades.push({
        wordIndexInTurn: i,
        mushafWordPosition: turn.wordStartIdx + i + 1,
        uthmaniWord: uthmani,
        normalizedWord: refNorm,
        status: WordGradeStatus.WORD_ERROR,
        tokenConfidence: tokenConf,
        matchedHypWord: hypWord,
      });
    } else {
      rasmCorrectCount += 1;
      // Combine pre-tokenized posterior with actual emitted CTC word posterior so valid BPE
      // tokenization differences (e.g. without sukoon tokens) never drop confidence to 0%.
      const conf = Math.max(tokenConf, alignedDecodedConf);
      effectiveConfSum += conf;
      const hasTashkeelErr = findTashkeelMismatch(hypWord, refNorm, qariWord, isFinalWordInTurn);
      if (hasTashkeelErr) {
        wordGrades.push({
          wordIndexInTurn: i,
          mushafWordPosition: turn.wordStartIdx + i + 1,
          uthmaniWord: uthmani,
          normalizedWord: refNorm,
          status: WordGradeStatus.TASHKEEL_ERROR,
          tokenConfidence: conf,
          matchedHypWord: hypWord,
        });
      } else {
        tashkeelCleanCount += 1;
        wordGrades.push({
          wordIndexInTurn: i,
          mushafWordPosition: turn.wordStartIdx + i + 1,
          uthmaniWord: uthmani,
          normalizedWord: refNorm,
          status: WordGradeStatus.CORRECT,
          tokenConfidence: conf,
          matchedHypWord: hypWord,
        });
      }
    }
  }

  const sWord = rasmCorrectCount / nRef;
  const sTashkeel = rasmCorrectCount > 0 ? tashkeelCleanCount / nRef : 0.0;
  const hasAnyConfSource =
    wordConfidences.length > 0 || (effectiveHypConfs && effectiveHypConfs.length > 0);
  const sConf = hasAnyConfSource ? Math.max(0, Math.min(1, effectiveConfSum / nRef)) : sWord;

  const rawScore = 100.0 * (0.55 * sWord + 0.25 * sTashkeel + 0.2 * sConf);
  const roundedScore = Math.round(rawScore * 10) / 10;
  const passed = roundedScore >= passThresholdPercent && sWord >= minWordAccuracy;

  return {
    surah,
    ayah,
    turnIndex: turn.turnIndex,
    totalTurns: turn.totalTurns,
    scorePercent: roundedScore,
    wordAccuracy: sWord,
    tashkeelAccuracy: sTashkeel,
    confidenceScore: sConf,
    passed,
    noSpeechDetected: false,
    decodedTranscript: hypWords.join(' '),
    wordGrades,
  };
}

export function evaluateTurn(
  surah: number,
  ayah: number,
  turn: TurnSpec,
  logprobs: Float32Array[],
  vocab: string[],
  blankId = DEFAULT_BLANK_ID,
  passThresholdPercent = 65.0,
  minWordAccuracy = 0.65,
): TurnEvaluationResult {
  const decoded = greedyCtcDecodeWithConfidences(logprobs, vocab, blankId);
  const wordConfidences = computeSelectiveMonotonicTokenConfidences(turn, logprobs, vocab);
  return gradeDecodedWords(
    surah,
    ayah,
    turn,
    decoded.words,
    wordConfidences,
    passThresholdPercent,
    minWordAccuracy,
    decoded.wordConfidences,
  );
}

export function computeStarsFromGrade(evalResult: TurnEvaluationResult): number {
  if (evalResult.noSpeechDetected || !evalResult.passed) return 0;
  if (evalResult.scorePercent >= 92.0) return 3;
  if (evalResult.scorePercent >= 80.0) return 2;
  return 1;
}
