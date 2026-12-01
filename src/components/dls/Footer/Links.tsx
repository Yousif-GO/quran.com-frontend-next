import classNames from 'classnames';
import Trans from 'next-translate/Trans';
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
        { text: t('home'), url: '/' },
        { text: 'Kids Mode (Progress Islands)', url: '/kids' },
        {
          text: 'Listen & Repeat Classroom',
          url: '/kids/lesson?surah=1&ayah=1&mode=listen_repeat',
        },
        { text: 'Memory Flashcards', url: '/flashcards' },
        { text: t('about'), url: '/about-us' },
        { text: t('privacy'), url: '/privacy' },
        {
          text: 'Contact & Issues (GitHub)',
          url: 'https://github.com/Yousif-GO/quran.com-frontend-next/issues',
          isExternal: true,
        },
        {
          text: 'Contribute (GitHub)',
          url: 'https://github.com/Yousif-GO/quran.com-frontend-next',
          isExternal: true,
        },
      ],
    },
    {
      title: t('our-projects'),
      links: [
        {
          text: 'QuranAI.live (Web Source)',
          url: 'https://github.com/Yousif-GO/quran.com-frontend-next',
          isExternal: true,
        },
        {
          text: 'Quran Teacher (Android App)',
          url: 'https://github.com/Yousif-GO/quran-teacher',
          isExternal: true,
        },
        {
          text: 'Open Quran ASR Models (Hugging Face)',
          url: 'https://huggingface.co/yousifgamalo/quran-asr-onnx',
          isExternal: true,
        },
        { text: 'Quran.com (Upstream Credit)', url: 'https://quran.com', isExternal: true },
        {
          text: 'Quran For Android (Quran.com)',
          url: 'https://play.google.com/store/apps/details?id=com.quran.labs.androidquran',
          isExternal: true,
        },
        {
          text: 'Quran iOS (Quran.com)',
          url: 'https://apps.apple.com/us/app/quran-by-quran-com-%D9%82%D8%B1%D8%A2%D9%86/id1118663303',
          isExternal: true,
        },
      ],
      description: (
        <Trans
          i18nKey="common:projects-desc"
          components={{
            link: <Link href="https://quran.foundation" variant={LinkVariant.Blend} isNewTab />,
          }}
        />
      ),
    },
    {
      title: t('popular-links'),
      loading: isLoading,
      links: [
        // We add ids here so that we use them as keys in the map function because urls might still be loading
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
                <p className={link.className}>{link.text}</p>
              ) : (
                <Link
                  href={link.url}
                  className={link.className}
                  variant={LinkVariant.Primary}
                  isNewTab={!!link.isExternal}
                  {...(link.onClick && { onClick: link.onClick })}
                >
                  {link.text}
                </Link>
              )}
            </div>
          ))}
          {group.description && <div className={styles.groupDescription}>{group.description}</div>}
        </div>
      ))}
    </div>
  );
};

export default Links;
