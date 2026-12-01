import classNames from 'classnames';
import useTranslation from 'next-translate/useTranslation';

import styles from './Footer.module.scss';

import Link, { LinkVariant } from '@/dls/Link/Link';
import useGetChaptersData from '@/hooks/useGetChaptersData';

const Links = () => {
  const { t, lang } = useTranslation('common');
  const chaptersData = useGetChaptersData(lang);
  const isLoading = !chaptersData;

  const getChapterSlug = (id) => (!isLoading ? `/${chaptersData[id].slug}` : undefined);

  const linksGroup = [
    {
      title: t('navigate'),
      links: [
        { text: 'Kids Mode (Home)', url: '/' },
        { text: 'Normal Quran Reader', url: '/quran' },
        {
          text: 'Listen & Repeat Classroom',
          url: '/kids/lesson?surah=1&ayah=1&mode=listen_repeat',
        },
        { text: 'Memory Flashcards', url: '/flashcards' },
        { text: 'About & Open-Source Credits', url: '/about-us' },
        { text: 'Privacy (100% On-Device)', url: '/privacy' },
      ],
    },
    {
      title: t('our-projects'),
      links: [
        {
          text: 'QuranAI.live (Web Source on GitHub)',
          url: 'https://github.com/Yousif-GO/quran.com-frontend-next',
          isExternal: true,
        },
        {
          text: 'Quran Teacher (Android App on GitHub)',
          url: 'https://github.com/Yousif-GO/quran-teacher',
          isExternal: true,
        },
        {
          text: 'Open Quran ASR Models (Hugging Face)',
          url: 'https://huggingface.co/yousifgamalo/quran-asr-onnx',
          isExternal: true,
        },
        {
          text: 'Contact & Issues (GitHub)',
          url: 'https://github.com/Yousif-GO/quran.com-frontend-next/issues',
          isExternal: true,
        },
      ],
    },
    {
      title: t('popular-links'),
      loading: isLoading,
      links: [
        { id: '/ayatul-kursi', text: t('quick-links:ayat-ul-kursi'), url: '/ayatul-kursi' },
        { id: '36', text: t('quick-links:yaseen'), url: getChapterSlug('36') },
        { id: '67', text: t('quick-links:mulk'), url: getChapterSlug('67') },
        { id: '55', text: t('quick-links:rahman'), url: getChapterSlug('55') },
        { id: '56', text: t('quick-links:waqiah'), url: getChapterSlug('56') },
        { id: '18', text: t('quick-links:kahf'), url: getChapterSlug('18') },
        { id: '73', text: t('quick-links:muzzammil'), url: getChapterSlug('73') },
      ],
    },
  ];

  return (
    <div className={styles.groupListContainer}>
      {linksGroup.map((group) => (
        <div className={styles.group} key={group.title}>
          <div className={styles.groupTitle}>{group.title}</div>
          {group.links.map((link) => (
            <div
              key={link.id || link.url}
              className={classNames(
                styles.linkContainer,
                group.loading && styles.disabledlinkContainer,
              )}
            >
              {group.loading ? (
                <p>{link.text}</p>
              ) : (
                <Link href={link.url} variant={LinkVariant.Primary} isNewTab={!!link.isExternal}>
                  {link.text}
                </Link>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

export default Links;
