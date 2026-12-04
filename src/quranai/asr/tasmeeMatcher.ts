import { levenshteinDistance, matchesPhoneticRasm, phoneticRasm } from './quranRecitationGrader';

const DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const HAMZA_VARIANTS_REGEX = /[أإآٱءؤئ]/g;

export const BASMALAH_RASMS = new Set(['بسم', 'لله', 'لرحمن', 'لرحيم']);
export const ISTIADHAH_RASMS = new Set(['عوذ', 'بلله', 'لله', 'من', 'لشيطن', 'لرجيم']);
const MIN_PREFIX_RASM_LEN = 3;
const MAX_CATCH_UP_OFFSET = 8;
const MAX_FAR_SINGLE_OFFSET = 6;

export function lexicalSkeleton(word: string): string {
  if (!word) return '';
  const cleaned = word
    .replace(DIACRITICS_REGEX, '')
    .replace(/ـ/g, '')
    .replace(HAMZA_VARIANTS_REGEX, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
  let res = '';
  for (let i = 0; i < cleaned.length; i += 1) {
    const code = cleaned.charCodeAt(i);
    if (code >= 0x0621 && code <= 0x064a) {
      res += cleaned[i];
    }
  }
  return res;
}

export function softConsonantRasm(word: string): string {
  const rasm = phoneticRasm(word);
  if (!rasm) return '';
  let out = '';
  for (let i = 0; i < rasm.length; i += 1) {
    const ch = rasm[i];
    if (ch === 'ص') out += 'س';
    else if (ch === 'ض') out += 'د';
    else if (ch === 'ط') out += 'ت';
    else if (ch === 'ظ') out += 'ذ';
    else out += ch;
  }
  return out;
}

export function lcsSimilarity(a: string, b: string): number {
  if (a === b) return 1.0;
  if (!a || !b) return 0.0;
  const n = a.length;
  const m = b.length;
  let prev = new Int32Array(m + 1);
  let curr = new Int32Array(m + 1);
  for (let i = 1; i <= n; i += 1) {
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j += 1) {
      curr[j] = ca === b.charCodeAt(j - 1) ? prev[j - 1] + 1 : Math.max(prev[j], curr[j - 1]);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return (2.0 * prev[m]) / (n + m);
}

export function matchesExactSkeleton(
  hypWord: string,
  refNormWord: string,
  qariOnnxWord = refNormWord,
): boolean {
  const effectiveQari = qariOnnxWord || refNormWord;
  if (matchesPhoneticRasm(hypWord, refNormWord, effectiveQari)) return true;

  const hLex = lexicalSkeleton(hypWord);
  const rLex = lexicalSkeleton(refNormWord);
  const qLex = lexicalSkeleton(effectiveQari);
  if (!hLex || !rLex) return false;
  if (rLex.length >= 2 && (hLex === rLex || hLex === qLex)) return true;

  const hSoft = softConsonantRasm(hypWord);
  const rSoft = softConsonantRasm(refNormWord);
  const qSoft = softConsonantRasm(effectiveQari);
  if (rLex.length >= 3 && hSoft.length >= 2 && (hSoft === rSoft || hSoft === qSoft)) {
    return true;
  }
  return false;
}

export function matchesFollowAlongWord(
  hypWord: string,
  refNormWord: string,
  qariOnnxWord = refNormWord,
): boolean {
  const effectiveQari = qariOnnxWord || refNormWord;
  if (matchesExactSkeleton(hypWord, refNormWord, effectiveQari)) return true;

  const hLex = lexicalSkeleton(hypWord);
  const rLex = lexicalSkeleton(refNormWord);
  const qLex = lexicalSkeleton(effectiveQari);
  if (!hLex || !rLex) return false;

  const hSoft = softConsonantRasm(hypWord);
  const rSoft = softConsonantRasm(refNormWord);
  const qSoft = softConsonantRasm(effectiveQari);
  const hr = phoneticRasm(hypWord);
  const rr = phoneticRasm(refNormWord);
  const qr = phoneticRasm(effectiveQari);

  const maxRefRasmLen = Math.max(rr.length, qr.length);
  if (maxRefRasmLen >= 4 && hr.length >= 3 && hSoft.length > 0) {
    const sameLeading =
      (rSoft.length > 0 && hSoft[0] === rSoft[0]) ||
      (qSoft.length > 0 && hSoft[0] === qSoft[0]) ||
      hLex[0] === rLex[0] ||
      (qLex.length > 0 && hLex[0] === qLex[0]);
    if (sameLeading) {
      const maxEdits = maxRefRasmLen >= 8 ? 2 : 1;
      const softDist = Math.min(
        levenshteinDistance(rSoft, hSoft),
        levenshteinDistance(qSoft || rSoft, hSoft),
      );
      if (softDist <= maxEdits) return true;
    }
  }
  return false;
}

export function matchesMergedTwoWords(
  hypWord: string,
  ref1Norm: string,
  ref1Qari: string,
  ref2Norm: string,
  ref2Qari: string,
): boolean {
  const joinedNorm = ref1Norm + ref2Norm;
  const joinedQari = (ref1Qari || ref1Norm) + (ref2Qari || ref2Norm);
  const hr = phoneticRasm(hypWord);
  const jr = phoneticRasm(joinedNorm);
  const jqr = phoneticRasm(joinedQari);
  if (hr.length < 3 || jr.length < 3) return false;
  if (hr === jr || hr === jqr) return true;

  // Handle Idgham Bila Ghunnah across word boundary (e.g. يَكُن لَّهُ -> يَكُلَّهُ)
  const r1 = phoneticRasm(ref1Norm);
  const r2Raw = phoneticRasm(ref2Norm);
  const r2Silat =
    r2Raw.length >= 3 && (r2Raw.endsWith('هو') || r2Raw.endsWith('هي'))
      ? r2Raw.slice(0, -1)
      : r2Raw;
  if (hr === r1 + r2Silat) return true;
  if (r1.endsWith('ن') && (r2Silat.startsWith('ل') || r2Silat.startsWith('ر'))) {
    if (hr === r1.slice(0, -1) + r2Silat) return true;
  }

  const hLex = lexicalSkeleton(hypWord);
  const jLex = lexicalSkeleton(joinedNorm);
  const jqLex = lexicalSkeleton(joinedQari);
  if (hLex.length >= 4 && (hLex === jLex || hLex === jqLex)) return true;

  if (jr.length >= 5 && hr.length >= 4) {
    if (Math.max(lcsSimilarity(jr, hr), lcsSimilarity(jqr, hr)) >= 0.84) return true;
  }
  return false;
}

export function matchesWaslCarryover(
  hypWord: string,
  prevNorm: string,
  prevQari: string,
  targetNorm: string,
  targetQari: string,
): boolean {
  const targetRasm = phoneticRasm(targetNorm);
  const targetLex = lexicalSkeleton(targetNorm);
  if (targetRasm.length < 2 && targetLex.length < 3) return false;
  return matchesMergedTwoWords(hypWord, prevNorm, prevQari, targetNorm, targetQari);
}

function canServeAsNearCatchUpAnchor(
  frontierNorm: string,
  frontierQari: string,
  lookNorm: string,
  lookQari: string,
): boolean {
  const fRasm = phoneticRasm(frontierNorm);
  const fqRasm = phoneticRasm(frontierQari || frontierNorm);
  const lRasm = phoneticRasm(lookNorm);
  const lqRasm = phoneticRasm(lookQari || lookNorm);
  const fLex = lexicalSkeleton(frontierNorm);
  const lLex = lexicalSkeleton(lookNorm);

  if (lRasm === fRasm && lLex === fLex) return false;
  if (lqRasm === fqRasm && lLex === fLex) return false;

  const maxRasmLen = Math.max(lRasm.length, lqRasm.length);
  const maxLexLen = Math.max(lLex.length, lexicalSkeleton(lookQari || lookNorm).length);
  return maxRasmLen >= 3 || maxLexLen >= 3 || maxRasmLen >= 2;
}

function canServeAsFarSingleWordAnchor(
  lookNorm: string,
  lookQari: string,
  intermediateRasms: Set<string>,
): boolean {
  const lRasm = phoneticRasm(lookNorm);
  const lqRasm = phoneticRasm(lookQari || lookNorm);
  if (intermediateRasms.has(lRasm) || intermediateRasms.has(lqRasm)) return false;
  const maxRasmLen = Math.max(lRasm.length, lqRasm.length);
  const maxLexLen = Math.max(
    lexicalSkeleton(lookNorm).length,
    lexicalSkeleton(lookQari || lookNorm).length,
  );
  return maxRasmLen >= 4 || maxLexLen >= 5;
}

export interface AyahRevealSpec {
  surah: number;
  ayah: number;
  uthmaniWords: string[];
  normalizedWords: string[];
  qariOnnxWords: string[];
}

function skipLeadingBasmalahIfNeeded(spec: AyahRevealSpec, hypWords: string[]): number {
  if (spec.ayah !== 1 || hypWords.length < 2) return 0;
  let idx = 0;

  // 1. Skip optional Isti'adhah ("أعوذ بالله من الشيطان الرجيم") at start of Ayah 1
  if (idx < hypWords.length && phoneticRasm(hypWords[idx]) === 'عوذ') {
    let i = idx;
    let matched = 0;
    while (i < hypWords.length && i - idx < 5) {
      if (ISTIADHAH_RASMS.has(phoneticRasm(hypWords[i]))) {
        matched += 1;
        i += 1;
      } else {
        break;
      }
    }
    if (matched >= 2) {
      idx = i;
    }
  }

  // 2. Skip optional Basmalah ("بسم الله الرحمن الرحيم") before Surahs 2..114 Ayah 1
  if (spec.surah !== 1 && idx < hypWords.length) {
    let i = idx;
    let matched = 0;
    while (i < hypWords.length && i - idx < 4) {
      if (BASMALAH_RASMS.has(phoneticRasm(hypWords[i]))) {
        matched += 1;
        i += 1;
      } else {
        break;
      }
    }
    if (matched >= 2) {
      idx = i;
    }
  }

  return idx;
}

function consumeAlreadyRevealedSubsequence(
  spec: AyahRevealSpec,
  revealedCount: number,
  hypWords: string[],
): number {
  let hypIdx = skipLeadingBasmalahIfNeeded(spec, hypWords);
  let refIdx = 0;
  while (refIdx < revealedCount && hypIdx < hypWords.length) {
    const refNorm = spec.normalizedWords[refIdx] ?? spec.uthmaniWords[refIdx];
    const refQari = spec.qariOnnxWords[refIdx] ?? refNorm;
    const hypW = hypWords[hypIdx];

    if (refIdx + 1 < revealedCount) {
      const nextNorm = spec.normalizedWords[refIdx + 1] ?? spec.uthmaniWords[refIdx + 1];
      const nextQari = spec.qariOnnxWords[refIdx + 1] ?? nextNorm;
      if (matchesMergedTwoWords(hypW, refNorm, refQari, nextNorm, nextQari)) {
        refIdx += 2;
        hypIdx += 1;
        continue;
      }
    }

    if (matchesFollowAlongWord(hypW, refNorm, refQari)) {
      refIdx += 1;
      hypIdx += 1;
      continue;
    }

    if (
      hypIdx + 1 < hypWords.length &&
      matchesFollowAlongWord(hypW + hypWords[hypIdx + 1], refNorm, refQari)
    ) {
      refIdx += 1;
      hypIdx += 2;
      continue;
    }

    // Look ahead in ref[0..revealedCount): when refIdx === 0 (rolling window rolled past word 0),
    // search all revealed words so long verses (e.g. 1:7, 2:282) re-anchor cleanly.
    let foundRef = -1;
    const refEnd = refIdx === 0 ? revealedCount : Math.min(revealedCount, refIdx + 4);
    for (let r = refIdx + 1; r < refEnd; r += 1) {
      const rn = spec.normalizedWords[r] ?? spec.uthmaniWords[r];
      const rq = spec.qariOnnxWords[r] ?? rn;
      if (matchesFollowAlongWord(hypW, rn, rq)) {
        foundRef = r;
        break;
      }
    }
    if (foundRef !== -1) {
      refIdx = foundRef + 1;
      hypIdx += 1;
      continue;
    }
    break;
  }
  return hypIdx;
}

function matchesRasmPrefixAtLeast3(
  hypWord: string,
  targetNorm: string,
  targetQari: string,
): boolean {
  const hr = phoneticRasm(hypWord);
  if (hr.length < MIN_PREFIX_RASM_LEN) return false;
  const rr = phoneticRasm(targetNorm);
  const qr = phoneticRasm(targetQari || targetNorm);
  return rr.startsWith(hr) || qr.startsWith(hr);
}

/**
 * Monotonic streaming follow-along word reveal matcher (never decreases).
 * Supports exact/forgiving match, Wasl merges, split tokens, carryover, >=3-letter prefix,
 * and +1..+8 lookahead catch-up recovery.
 */
export function computeNextRevealedCount(
  spec: AyahRevealSpec,
  currentRevealedCount: number,
  hypWords: string[],
  hadSilenceGapSinceLastReveal = false,
): number {
  const totalWords = spec.uthmaniWords.length;
  if (totalWords <= 0) return 0;
  let revealed = Math.max(0, Math.min(currentRevealedCount, totalWords));
  if (revealed >= totalWords || hypWords.length === 0) return revealed;

  let hypIdx =
    revealed > 0 && !hadSilenceGapSinceLastReveal
      ? consumeAlreadyRevealedSubsequence(spec, revealed, hypWords)
      : skipLeadingBasmalahIfNeeded(spec, hypWords);

  while (revealed < totalWords && hypIdx < hypWords.length) {
    const hypWord = hypWords[hypIdx];
    const isLastHypWord = hypIdx === hypWords.length - 1;
    const targetNorm = spec.normalizedWords[revealed] ?? spec.uthmaniWords[revealed];
    const targetQari = spec.qariOnnxWords[revealed] ?? targetNorm;

    // 1a. Merged 2-word Wasl/Idgham token
    if (revealed + 1 < totalWords) {
      const nextNorm = spec.normalizedWords[revealed + 1] ?? spec.uthmaniWords[revealed + 1];
      const nextQari = spec.qariOnnxWords[revealed + 1] ?? nextNorm;
      if (matchesMergedTwoWords(hypWord, targetNorm, targetQari, nextNorm, nextQari)) {
        revealed = Math.min(totalWords, revealed + 2);
        hypIdx += 1;
        continue;
      }
    }

    // 1b. Direct follow-along word match
    if (matchesFollowAlongWord(hypWord, targetNorm, targetQari)) {
      const isExactHere = matchesExactSkeleton(hypWord, targetNorm, targetQari);
      let hasBetterUpcomingExact = false;
      if (!isExactHere) {
        const limit = Math.min(totalWords - 1, revealed + 6);
        for (let aheadIdx = revealed + 1; aheadIdx <= limit; aheadIdx += 1) {
          const an = spec.normalizedWords[aheadIdx] ?? spec.uthmaniWords[aheadIdx];
          const aq = spec.qariOnnxWords[aheadIdx] ?? an;
          if (matchesExactSkeleton(hypWord, an, aq)) {
            hasBetterUpcomingExact = true;
            break;
          }
        }
      }
      if (!hasBetterUpcomingExact) {
        revealed += 1;
        hypIdx += 1;
        continue;
      }
    }

    // 1c. Split 2-hypothesis compound word
    if (
      hypIdx + 1 < hypWords.length &&
      matchesFollowAlongWord(hypWord + hypWords[hypIdx + 1], targetNorm, targetQari)
    ) {
      revealed += 1;
      hypIdx += 2;
      continue;
    }

    // 1d. Wasl carryover
    if (revealed > 0) {
      const prevNorm = spec.normalizedWords[revealed - 1] ?? spec.uthmaniWords[revealed - 1];
      const prevQari = spec.qariOnnxWords[revealed - 1] ?? prevNorm;
      if (matchesWaslCarryover(hypWord, prevNorm, prevQari, targetNorm, targetQari)) {
        revealed += 1;
        hypIdx += 1;
        continue;
      }
    }

    // 1e. >= 3-letter Rasm prefix on the last spoken word
    if (isLastHypWord && matchesRasmPrefixAtLeast3(hypWord, targetNorm, targetQari)) {
      revealed += 1;
      hypIdx += 1;
      break;
    }

    // 2. Multi-word catch-up recovery (+1..+8)
    const maxOffset = Math.min(MAX_CATCH_UP_OFFSET, totalWords - 1 - revealed);
    let didCatchUp = false;

    // Near (+1..+2)
    for (let offset = 1; offset <= Math.min(2, maxOffset) && !didCatchUp; offset += 1) {
      const lookIdx = revealed + offset;
      const lookNorm = spec.normalizedWords[lookIdx] ?? spec.uthmaniWords[lookIdx];
      const lookQari = spec.qariOnnxWords[lookIdx] ?? lookNorm;

      if (lookIdx + 1 < totalWords) {
        const look2Norm = spec.normalizedWords[lookIdx + 1] ?? spec.uthmaniWords[lookIdx + 1];
        const look2Qari = spec.qariOnnxWords[lookIdx + 1] ?? look2Norm;
        if (
          hypIdx + 1 < hypWords.length &&
          matchesFollowAlongWord(hypWord, lookNorm, lookQari) &&
          matchesFollowAlongWord(hypWords[hypIdx + 1], look2Norm, look2Qari)
        ) {
          revealed = Math.min(totalWords, lookIdx + 2);
          hypIdx += 2;
          didCatchUp = true;
          break;
        }
        if (matchesMergedTwoWords(hypWord, lookNorm, lookQari, look2Norm, look2Qari)) {
          revealed = Math.min(totalWords, lookIdx + 2);
          hypIdx += 1;
          didCatchUp = true;
          break;
        }
      }

      if (canServeAsNearCatchUpAnchor(targetNorm, targetQari, lookNorm, lookQari)) {
        if (matchesFollowAlongWord(hypWord, lookNorm, lookQari)) {
          revealed = Math.min(totalWords, lookIdx + 1);
          hypIdx += 1;
          didCatchUp = true;
          break;
        }
        if (
          hypIdx + 1 < hypWords.length &&
          matchesFollowAlongWord(hypWord + hypWords[hypIdx + 1], lookNorm, lookQari)
        ) {
          revealed = Math.min(totalWords, lookIdx + 1);
          hypIdx += 2;
          didCatchUp = true;
          break;
        }
      }
    }

    // Far (+3..+8 phrase or +3..+6 distinctive single word)
    if (!didCatchUp && maxOffset >= 3) {
      const intermediateRasms = new Set<string>();
      for (let idx = revealed; idx <= Math.min(revealed + 2, totalWords - 1); idx += 1) {
        const rn = spec.normalizedWords[idx] ?? spec.uthmaniWords[idx];
        const rq = spec.qariOnnxWords[idx] ?? rn;
        intermediateRasms.add(phoneticRasm(rn));
        intermediateRasms.add(phoneticRasm(rq));
      }

      for (let offset = 3; offset <= maxOffset; offset += 1) {
        const lookIdx = revealed + offset;
        const lookNorm = spec.normalizedWords[lookIdx] ?? spec.uthmaniWords[lookIdx];
        const lookQari = spec.qariOnnxWords[lookIdx] ?? lookNorm;

        if (lookIdx + 1 < totalWords) {
          const look2Norm = spec.normalizedWords[lookIdx + 1] ?? spec.uthmaniWords[lookIdx + 1];
          const look2Qari = spec.qariOnnxWords[lookIdx + 1] ?? look2Norm;
          if (
            hypIdx + 1 < hypWords.length &&
            matchesFollowAlongWord(hypWord, lookNorm, lookQari) &&
            matchesFollowAlongWord(hypWords[hypIdx + 1], look2Norm, look2Qari)
          ) {
            revealed = Math.min(totalWords, lookIdx + 2);
            hypIdx += 2;
            didCatchUp = true;
            break;
          }
        }

        if (
          offset <= MAX_FAR_SINGLE_OFFSET &&
          canServeAsFarSingleWordAnchor(lookNorm, lookQari, intermediateRasms) &&
          matchesFollowAlongWord(hypWord, lookNorm, lookQari)
        ) {
          revealed = Math.min(totalWords, lookIdx + 1);
          hypIdx += 1;
          didCatchUp = true;
          break;
        }

        intermediateRasms.add(phoneticRasm(lookNorm));
        intermediateRasms.add(phoneticRasm(lookQari));
      }
    }

    if (didCatchUp) continue;

    // Unmatched noise token
    hypIdx += 1;
  }

  return Math.max(currentRevealedCount, Math.min(revealed, totalWords));
}

export function evaluateCrossAyahContinuation(
  currentSpec: AyahRevealSpec,
  currentRevealedCount: number,
  nextSpec: AyahRevealSpec,
  decodedHypWords: string[],
): number {
  const remaining = currentSpec.uthmaniWords.length - currentRevealedCount;
  if (
    remaining < 1 ||
    remaining > 3 ||
    nextSpec.uthmaniWords.length === 0 ||
    decodedHypWords.length === 0
  ) {
    return 0;
  }

  const unconsumedStart = consumeAlreadyRevealedSubsequence(
    currentSpec,
    currentRevealedCount,
    decodedHypWords,
  );
  if (unconsumedStart >= decodedHypWords.length) return 0;

  const remainingRasms = new Set<string>();
  for (let idx = currentRevealedCount; idx < currentSpec.uthmaniWords.length; idx += 1) {
    const rn = currentSpec.normalizedWords[idx] ?? currentSpec.uthmaniWords[idx];
    remainingRasms.add(phoneticRasm(rn));
  }

  const next0Norm = nextSpec.normalizedWords[0] ?? nextSpec.uthmaniWords[0];
  const next0Qari = nextSpec.qariOnnxWords[0] ?? next0Norm;
  const next0Rasm = phoneticRasm(next0Norm);

  for (let j = unconsumedStart; j < decodedHypWords.length; j += 1) {
    const hypW = decodedHypWords[j];
    if (nextSpec.uthmaniWords.length >= 2) {
      const next1Norm = nextSpec.normalizedWords[1] ?? nextSpec.uthmaniWords[1];
      const next1Qari = nextSpec.qariOnnxWords[1] ?? next1Norm;
      if (
        j + 1 < decodedHypWords.length &&
        matchesFollowAlongWord(hypW, next0Norm, next0Qari) &&
        matchesFollowAlongWord(decodedHypWords[j + 1], next1Norm, next1Qari)
      ) {
        return Math.min(nextSpec.uthmaniWords.length, 2);
      }
      if (matchesMergedTwoWords(hypW, next0Norm, next0Qari, next1Norm, next1Qari)) {
        return Math.min(nextSpec.uthmaniWords.length, 2);
      }
    }

    if (
      remaining <= 2 &&
      next0Rasm.length >= 4 &&
      !remainingRasms.has(next0Rasm) &&
      matchesFollowAlongWord(hypW, next0Norm, next0Qari)
    ) {
      return 1;
    }
  }
  return 0;
}
