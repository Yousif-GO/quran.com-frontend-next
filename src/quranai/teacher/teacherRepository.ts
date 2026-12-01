import { fetchAndCacheArrayBuffer, getTeacherFullJsonAsset } from '@/quranai/asr/assetCache';
import {
  AssetDownloadProgress,
  TEACHER_QARIS,
  TeacherQariId,
  TeacherVerseSpec,
  TurnSpec,
} from '@/quranai/types';

export const SURAH_AYAH_COUNTS: number[] = [
  0, // 1-indexed
  7,
  286,
  200,
  176,
  120,
  165,
  206,
  75,
  129,
  109,
  123,
  111,
  43,
  52,
  99,
  128,
  111,
  110,
  98,
  135,
  112,
  78,
  118,
  64,
  77,
  227,
  93,
  88,
  69,
  60,
  34,
  30,
  73,
  54,
  45,
  83,
  182,
  88,
  75,
  85,
  54,
  53,
  89,
  59,
  37,
  35,
  38,
  29,
  18,
  45,
  60,
  49,
  62,
  55,
  78,
  96,
  29,
  22,
  24,
  13,
  14,
  11,
  11,
  18,
  12,
  12,
  30,
  52,
  52,
  44,
  28,
  28,
  20,
  56,
  40,
  31,
  50,
  40,
  46,
  42,
  29,
  19,
  36,
  25,
  22,
  17,
  19,
  26,
  30,
  20,
  15,
  21,
  11,
  8,
  8,
  19,
  5,
  8,
  8,
  11,
  11,
  8,
  3,
  9,
  5,
  4,
  7,
  3,
  6,
  3,
  5,
  4,
  5,
  6,
];

export const SURAH_NAMES_AR: string[] = [
  '',
  'الفاتحة',
  'البقرة',
  'آل عمران',
  'النساء',
  'المائدة',
  'الأنعام',
  'الأعراف',
  'الأنفال',
  'التوبة',
  'يونس',
  'هود',
  'يوسف',
  'الرعد',
  'إبراهيم',
  'الحجر',
  'النحل',
  'الإسراء',
  'الكهف',
  'مريم',
  'طه',
  'الأنبياء',
  'الحج',
  'المؤمنون',
  'النور',
  'الفرقان',
  'الشعراء',
  'النمل',
  'القصص',
  'العنكبوت',
  'الروم',
  'لقمان',
  'السجدة',
  'الأحزاب',
  'سبأ',
  'فاطر',
  'يس',
  'الصافات',
  'ص',
  'الزمر',
  'غافر',
  'فصلت',
  'الشورى',
  'الزخرف',
  'الدخان',
  'الجاثية',
  'الأحقاف',
  'محمد',
  'الفتح',
  'الحجرات',
  'ق',
  'الذاريات',
  'الطور',
  'النجم',
  'القمر',
  'الرحمن',
  'الواقعة',
  'الحديد',
  'المجادلة',
  'الحشر',
  'الممتحنة',
  'الصف',
  'الجمعة',
  'المنافقون',
  'التغابن',
  'الطلاق',
  'التحريم',
  'الملك',
  'القلم',
  'الحاقة',
  'المعارج',
  'نوح',
  'الجن',
  'المزمل',
  'المدثر',
  'القيامة',
  'الإنسان',
  'المرسلات',
  'النبأ',
  'النازعات',
  'عبس',
  'التكوير',
  'الانفطار',
  'المطففين',
  'الانشقاق',
  'البروج',
  'الطارق',
  'الأعلى',
  'الغاشية',
  'الفجر',
  'البلد',
  'الشمس',
  'الليل',
  'الضحى',
  'الشرح',
  'التين',
  'العلق',
  'القدر',
  'البينة',
  'الزلزلة',
  'العاديات',
  'القارعة',
  'التكاثر',
  'العصر',
  'الهمزة',
  'الفيل',
  'قريش',
  'الماعون',
  'الكوثر',
  'الكافرون',
  'النصر',
  'المسد',
  'الإخلاص',
  'الفلق',
  'الناس',
];

export const SURAH_NAMES_EN: string[] = [
  '',
  'Al-Fatiha',
  'Al-Baqarah',
  "Ali 'Imran",
  'An-Nisa',
  "Al-Ma'idah",
  "Al-An'am",
  "Al-A'raf",
  'Al-Anfal',
  'At-Tawbah',
  'Yunus',
  'Hud',
  'Yusuf',
  "Ar-Ra'd",
  'Ibrahim',
  'Al-Hijr',
  'An-Nahl',
  'Al-Isra',
  'Al-Kahf',
  'Maryam',
  'Taha',
  'Al-Anbiya',
  'Al-Hajj',
  "Al-Mu'minun",
  'An-Nur',
  'Al-Furqan',
  "Ash-Shu'ara",
  'An-Naml',
  'Al-Qasas',
  "Al-'Ankabut",
  'Ar-Rum',
  'Luqman',
  'As-Sajdah',
  'Al-Ahzab',
  'Saba',
  'Fatir',
  'Ya-Sin',
  'As-Saffat',
  'Sad',
  'Az-Zumar',
  'Ghafir',
  'Fussilat',
  'Ash-Shuraa',
  'Az-Zukhruf',
  'Ad-Dukhan',
  'Al-Jathiyah',
  'Al-Ahqaf',
  'Muhammad',
  'Al-Fath',
  'Al-Hujurat',
  'Qaf',
  'Adh-Dhariyat',
  'At-Tur',
  'An-Najm',
  'Al-Qamar',
  'Ar-Rahman',
  "Al-Waqi'ah",
  'Al-Hadid',
  'Al-Mujadila',
  'Al-Hashr',
  'Al-Mumtahanah',
  'As-Saf',
  "Al-Jumu'ah",
  'Al-Munafiqun',
  'At-Taghabun',
  'At-Talaq',
  'At-Tahrim',
  'Al-Mulk',
  'Al-Qalam',
  'Al-Haqqah',
  "Al-Ma'arij",
  'Nuh',
  'Al-Jinn',
  'Al-Muzzammil',
  'Al-Muddaththir',
  'Al-Qiyamah',
  'Al-Insan',
  'Al-Mursalat',
  'An-Naba',
  "An-Nazi'at",
  "'Abasa",
  'At-Takwir',
  'Al-Infitar',
  'Al-Mutaffifin',
  'Al-Inshiqaq',
  'Al-Buruj',
  'At-Tariq',
  "Al-A'la",
  'Al-Ghashiyah',
  'Al-Fajr',
  'Al-Balad',
  'Ash-Shams',
  'Al-Layl',
  'Ad-Duhaa',
  'Ash-Sharh',
  'At-Tin',
  "Al-'Alaq",
  'Al-Qadr',
  'Al-Bayyinah',
  'Az-Zalzalah',
  "Al-'Adiyat",
  "Al-Qari'ah",
  'At-Takathur',
  "Al-'Asr",
  'Al-Humazah',
  'Al-Fil',
  'Quraysh',
  "Al-Ma'un",
  'Al-Kawthar',
  'Al-Kafirun',
  'An-Nasr',
  'Al-Masad',
  'Al-Ikhlas',
  'Al-Falaq',
  'An-Nas',
];

export function getAyahCountForSurah(surah: number): number {
  return SURAH_AYAH_COUNTS[surah] ?? 0;
}

export function getSurahNameAr(surah: number): string {
  return SURAH_NAMES_AR[surah] ?? `سورة ${surah}`;
}

export function getSurahNameEn(surah: number): string {
  return SURAH_NAMES_EN[surah] ?? `Surah ${surah}`;
}

export function pad3(num: number): string {
  return String(num).padStart(3, '0');
}

export function sanitizeTurns(rawTurns: TurnSpec[], fileDurationSec: number): TurnSpec[] {
  if (!rawTurns.length) return [];
  const nonEmpty =
    rawTurns.length > 1 && rawTurns.some((t) => t.uthmaniWords.length > 0)
      ? rawTurns.filter((t) => t.uthmaniWords.length > 0)
      : rawTurns;

  const count = nonEmpty.length;
  return nonEmpty.map((turn, idx) => {
    let qStart = Math.max(0, turn.qariStartSec);
    let qEnd = turn.qariEndSec;
    let kStart = turn.kidsStartSec;
    let kEnd = turn.kidsEndSec;

    if (qEnd <= qStart) {
      const prevEnd = idx > 0 ? nonEmpty[idx - 1].kidsEndSec : 0;
      if (prevEnd >= 0 && prevEnd < qEnd) {
        qStart = prevEnd;
      } else {
        qEnd = kStart > qStart ? kStart : qStart + 2.5;
      }
    }
    if (kStart < qEnd - 0.25) {
      kStart = qEnd;
    }
    if (kEnd <= kStart) {
      kEnd = fileDurationSec > kStart ? fileDurationSec : kStart + Math.max(2.0, qEnd - qStart);
    }
    const contiguousPlayback = turn.contiguousPlayback && Math.abs(kStart - qEnd) <= 0.35;
    return {
      ...turn,
      turnIndex: idx,
      totalTurns: count,
      qariStartSec: qStart,
      qariEndSec: qEnd,
      kidsStartSec: kStart,
      kidsEndSec: kEnd,
      contiguousPlayback,
    };
  });
}

function parseRawVerseEntry(
  key: string,
  entry: Record<string, any>,
  streamBaseUrl: string,
): TeacherVerseSpec | null {
  if (!entry || typeof entry !== 'object') return null;
  const [sStr, aStr] = key.split(':');
  const surah = Number(entry.surah ?? sStr);
  const ayah = Number(entry.ayah ?? aStr);
  if (!surah || !ayah) return null;

  const audioFile = entry.audio_file || `${pad3(surah)}${pad3(ayah)}.mp3`;
  const audioUrl = entry.audio_url || `${streamBaseUrl}${audioFile}`;
  const fileDurationSec = Number(entry.file_duration_sec ?? entry.duration_sec ?? 0);
  const rawTurnsArr = Array.isArray(entry.turns) ? entry.turns : [];

  const parsedTurns: TurnSpec[] = rawTurnsArr.map((t: Record<string, any>, idx: number) => {
    const uthmaniWords = Array.isArray(t.uthmani_words) ? t.uthmani_words.map(String) : [];
    const normalizedWords = Array.isArray(t.normalized_words)
      ? t.normalized_words.map(String)
      : uthmaniWords;
    const qariOnnxWords = Array.isArray(t.qari_onnx_words)
      ? t.qari_onnx_words.map(String)
      : normalizedWords;
    const tokenIds = Array.isArray(t.token_ids)
      ? t.token_ids.map(Number).filter(Number.isFinite)
      : [];

    const qStart = Number(t.qari_start_sec ?? 0);
    const qEnd = Number(t.qari_end_sec ?? fileDurationSec);
    const kStart = Number(t.kids_start_sec ?? qEnd);
    const kEnd = Number(t.kids_end_sec ?? kStart);

    return {
      turnIndex: Number(t.turn_index ?? idx),
      totalTurns: rawTurnsArr.length,
      wordStartIdx: Number(t.word_start_idx ?? 0),
      wordEndIdx: Number(t.word_end_idx ?? Math.max(0, uthmaniWords.length - 1)),
      qariStartSec: qStart,
      qariEndSec: qEnd,
      kidsStartSec: kStart,
      kidsEndSec: kEnd,
      contiguousPlayback: Boolean(t.contiguous_playback ?? true),
      cutReason: String(t.cut_reason ?? ''),
      uthmaniWords,
      normalizedWords,
      qariOnnxWords,
      tokenIds,
    };
  });

  const turns = sanitizeTurns(parsedTurns, fileDurationSec);

  return {
    surah,
    ayah,
    surahNameAr: String(entry.surah_name_ar || getSurahNameAr(surah)),
    uthmaniFull: String(entry.uthmani_full || turns.flatMap((t) => t.uthmaniWords).join(' ')),
    audioFile,
    audioUrl,
    fileDurationSec,
    totalTurns: turns.length,
    nextSurah: entry.next_surah ? Number(entry.next_surah) : null,
    nextAyah: entry.next_ayah ? Number(entry.next_ayah) : null,
    turns,
  };
}

/**
 * Slices a turn starting from `firstMistakeWordIdx` for "Repeat From First Mistake" Sheikh-only replay.
 */
export function buildMistakeTailTurn(turn: TurnSpec, firstMistakeWordIdx: number): TurnSpec {
  const n = turn.uthmaniWords.length;
  if (n <= 1 || firstMistakeWordIdx <= 0 || firstMistakeWordIdx >= n) return turn;
  const fraction = firstMistakeWordIdx / n;
  const qSpan = Math.max(0.4, turn.qariEndSec - turn.qariStartSec);
  const tailQariStart = Math.max(turn.qariStartSec, turn.qariStartSec + qSpan * fraction - 0.18);
  return {
    ...turn,
    wordStartIdx: turn.wordStartIdx + firstMistakeWordIdx,
    qariStartSec: tailQariStart,
    kidsStartSec: turn.qariEndSec,
    kidsEndSec: turn.qariEndSec,
    uthmaniWords: turn.uthmaniWords.slice(firstMistakeWordIdx),
    normalizedWords: turn.normalizedWords.slice(firstMistakeWordIdx),
    qariOnnxWords: turn.qariOnnxWords.slice(firstMistakeWordIdx),
  };
}

/**
 * Estimates start/end seconds for a single word within a turn for 0.75x Slow-Mo replay.
 */
export function estimateWordAudioWindow(
  turn: TurnSpec,
  wordIndexInTurn: number,
): { startSec: number; endSec: number } {
  const n = Math.max(1, turn.uthmaniWords.length);
  const clamped = Math.max(0, Math.min(wordIndexInTurn, n - 1));
  const span = Math.max(0.5, turn.qariEndSec - turn.qariStartSec);
  const seg = span / n;
  const startSec = Math.max(turn.qariStartSec, turn.qariStartSec + clamped * seg - 0.18);
  const endSec = Math.min(turn.qariEndSec + 0.15, turn.qariStartSec + (clamped + 1) * seg + 0.22);
  return { startSec, endSec };
}

class TeacherDatasetRepository {
  private juz30Cache = new Map<TeacherQariId, Record<string, TeacherVerseSpec>>();

  private fullCache = new Map<TeacherQariId, Record<string, TeacherVerseSpec>>();

  private isJuz30OrFatiha(surah: number): boolean {
    return surah === 1 || (surah >= 78 && surah <= 114);
  }

  private parseDatasetJson(
    rawJson: Record<string, any>,
    qariId: TeacherQariId,
  ): Record<string, TeacherVerseSpec> {
    const baseUrl = String(rawJson.stream_base_url || TEACHER_QARIS[qariId].streamBaseUrl);
    const versesRaw = (rawJson.verses || {}) as Record<string, any>;
    const map: Record<string, TeacherVerseSpec> = {};
    Object.entries(versesRaw).forEach(([key, entry]) => {
      const parsed = parseRawVerseEntry(key, entry, baseUrl);
      if (parsed) {
        map[`${parsed.surah}:${parsed.ayah}`] = parsed;
      }
    });
    return map;
  }

  public async loadJuz30(qariId: TeacherQariId): Promise<Record<string, TeacherVerseSpec>> {
    const existing = this.juz30Cache.get(qariId);
    if (existing) return existing;
    const res = await fetch(TEACHER_QARIS[qariId].bundledJuz30Path);
    if (!res.ok) throw new Error(`Failed loading bundled teacher dataset for ${qariId}`);
    const json = await res.json();
    const map = this.parseDatasetJson(json, qariId);
    this.juz30Cache.set(qariId, map);
    return map;
  }

  public async loadFull114(
    qariId: TeacherQariId,
    onProgress?: (progress: AssetDownloadProgress) => void,
  ): Promise<Record<string, TeacherVerseSpec>> {
    const existing = this.fullCache.get(qariId);
    if (existing) return existing;

    const spec = getTeacherFullJsonAsset(qariId);
    const buf = await fetchAndCacheArrayBuffer(spec, (loaded, total) => {
      onProgress?.({
        fileName: spec.id,
        label: spec.label,
        loadedBytes: loaded,
        totalBytes: total,
        overallPercent: Math.min(100, Math.round((loaded / Math.max(1, total)) * 100)),
      });
    });
    const text = new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '');
    const json = JSON.parse(text);
    const map = this.parseDatasetJson(json, qariId);
    this.fullCache.set(qariId, map);
    return map;
  }

  public async getVerse(
    qariId: TeacherQariId,
    surah: number,
    ayah: number,
    onProgress?: (progress: AssetDownloadProgress) => void,
  ): Promise<TeacherVerseSpec | null> {
    const key = `${surah}:${ayah}`;
    const full = this.fullCache.get(qariId);
    if (full && full[key]) return full[key];

    if (this.isJuz30OrFatiha(surah)) {
      const juz30 = await this.loadJuz30(qariId);
      if (juz30[key]) return juz30[key];
    }

    const loadedFull = await this.loadFull114(qariId, onProgress);
    return loadedFull[key] ?? null;
  }

  public getNextAyahCoords(surah: number, ayah: number): { surah: number; ayah: number } | null {
    const maxAyah = getAyahCountForSurah(surah);
    if (ayah < maxAyah) return { surah, ayah: ayah + 1 };
    if (surah < 114) return { surah: surah + 1, ayah: 1 };
    return null;
  }

  public getPrevAyahCoords(surah: number, ayah: number): { surah: number; ayah: number } | null {
    if (ayah > 1) return { surah, ayah: ayah - 1 };
    if (surah > 1) return { surah: surah - 1, ayah: getAyahCountForSurah(surah - 1) };
    return null;
  }
}

export const teacherRepository = new TeacherDatasetRepository();
