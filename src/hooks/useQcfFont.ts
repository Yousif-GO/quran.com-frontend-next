import { useCallback, useEffect, useRef } from 'react';

import { useDispatch, useSelector } from 'react-redux';

import useThemeDetector from './useThemeDetector';

import { ensureTajweedFontLoaded } from '@/quranai/tajweed/tajweedPageStore';
import { selectLoadedFontFaces, addLoadedFontFace } from '@/redux/slices/QuranReader/font-faces';
import ThemeType from '@/redux/types/ThemeType';
import { QuranFont } from '@/types/QuranReader';
import { removeItemFromArray } from '@/utils/array';
import { isFirefox } from '@/utils/device-detector';
import {
  getFontFaceNameForPage,
  getPagesByVerses,
  getQCFFontFaceSource,
  isQCFFont,
} from '@/utils/fontFaceHelper';
import Verse from 'types/Verse';

/**
 * This hook manually request the browser to download the font for each page
 * of QCF's V1 and V2 Mushafs. After each resource has been downloaded, we
 * store it in redux so that VerseText can use it to determine whether the fallback
 * text and font should be font or not.
 *
 * Notes, loaded font is reset every time the user switch the font
 * see src/components/Navbar/SettingsDrawer/QuranFontSection.tsx
 *
 * @param {QuranFont} quranFont
 * @param {Verse[]} verses
 */
const useQcfFont = (quranFont: QuranFont, verses: Verse[]) => {
  const currentlyFetchingFonts = useRef([]);
  const dispatch = useDispatch();
  const isFontQCF = isQCFFont(quranFont);
  const loadedFonts = useSelector(selectLoadedFontFaces);
  const { themeVariant } = useThemeDetector();

  const onFontLoaded = useCallback(
    (fontFace: string) => {
      dispatch(addLoadedFontFace(fontFace));
    },
    [dispatch],
  );

  const loadPageFont = useCallback(
    (pageNumber: number) => {
      const fontFaceName = getFontFaceNameForPage(quranFont, pageNumber);
      if (
        currentlyFetchingFonts.current.includes(fontFaceName) ||
        loadedFonts.includes(fontFaceName)
      ) {
        return;
      }
      currentlyFetchingFonts.current = [...currentlyFetchingFonts.current, fontFaceName];
      const clearFetching = () => {
        currentlyFetchingFonts.current = removeItemFromArray(
          fontFaceName,
          currentlyFetchingFonts.current,
        );
      };
      if (quranFont === QuranFont.TajweedV4 && !(isFirefox() && themeVariant === ThemeType.Dark)) {
        ensureTajweedFontLoaded(pageNumber)
          .then((ok) => ok && onFontLoaded(fontFaceName))
          .finally(clearFetching);
        return;
      }
      const fontFace = new FontFace(
        fontFaceName,
        getQCFFontFaceSource(quranFont, pageNumber, themeVariant),
      );
      fontFace.display = 'block';
      document.fonts.add(fontFace);
      fontFace
        .load()
        .then(() => onFontLoaded(fontFaceName))
        .finally(clearFetching);
    },
    [quranFont, loadedFonts, onFontLoaded, themeVariant],
  );

  // listen to changes in verses (this is due to infinite scrolling fetching more verses).
  useEffect(() => {
    if (isFontQCF && verses.length > 0) {
      getPagesByVerses(verses).forEach(loadPageFont);
    }
  }, [verses, isFontQCF, loadPageFont]);
};

export default useQcfFont;
