import React, { useCallback } from 'react';

import useTranslation from 'next-translate/useTranslation';
import { useDispatch } from 'react-redux';

import MoreMenuCollapsible from './MoreMenuCollapsible';
import NavigationDrawerItem from './NavigationDrawerItem';
import OurProjectsCollapsible from './OurProjectsCollapsible';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
import useGetContinueReadingUrl from '@/hooks/useGetContinueReadingUrl';
import IconApps from '@/icons/apps.svg';
import IconBookmarkFilled from '@/icons/bookmark_filled.svg';
import IconCode from '@/icons/code.svg';
import IconHeadphonesFilled from '@/icons/headphones-filled.svg';
import IconHome from '@/icons/home.svg';
import IconSchool from '@/icons/school.svg';
import { setIsNavigationDrawerOpen } from '@/redux/slices/navbar';
import { logButtonClick } from '@/utils/eventLogger';
import {
  APPS_URL,
  DEVELOPERS_URL,
  getMyQuranNavigationUrl,
  LEARNING_PLANS_URL,
  RADIO_URL,
  RECITERS_URL,
} from '@/utils/navigation';

interface NavigationDrawerListProps {
  accordionHeaderClassName?: string;
  accordionHeaderLeftClassName?: string;
  accordionContentClassName?: string;
  accordionItemTitleClassName?: string;
  projectsDescClassName?: string;
}

const NavigationDrawerList: React.FC<NavigationDrawerListProps> = ({
  accordionHeaderClassName,
  accordionHeaderLeftClassName,
  accordionContentClassName,
  accordionItemTitleClassName,
  projectsDescClassName,
}) => {
  const { lang, t } = useTranslation('common');
  const dispatch = useDispatch();
  const continueReadingUrl = useGetContinueReadingUrl();

  const isArabic = lang.startsWith('ar');

  const ITEMS = [
    {
      title: isArabic ? 'وضع الأطفال — جزر التقدم' : 'Kids Mode — Progress Islands',
      icon: <CrescentIslandIcon size={20} />,
      href: '/kids',
      eventName: 'navigation_drawer_kids_mode',
      isEvent: true,
    },
    {
      title: isArabic ? 'المعلم التفاعلي (استمع وردد)' : 'Memorization Classroom',
      icon: <IconSchool />,
      href: '/kids/lesson?surah=1&ayah=1&mode=listen_repeat',
      eventName: 'navigation_drawer_classroom',
    },
    {
      title: isArabic ? 'بطاقات المراجعة المتباعدة' : 'Memory Flashcards',
      icon: <IconBookmarkFilled />,
      href: '/flashcards',
      eventName: 'navigation_drawer_flashcards',
    },
    {
      title: t('read'),
      icon: <IconHome />,
      href: continueReadingUrl,
      eventName: 'navigation_drawer_read',
    },
    {
      title: t('learn'),
      icon: <IconSchool />,
      href: LEARNING_PLANS_URL,
      eventName: 'navigation_drawer_learn',
    },
    {
      title: t('my-quran'),
      icon: <IconBookmarkFilled />,
      href: getMyQuranNavigationUrl(),
      eventName: 'navigation_drawer_my_quran',
    },
    {
      title: t('quran-radio'),
      icon: <IconHeadphonesFilled />,
      href: RADIO_URL,
      eventName: 'navigation_drawer_quran_radio',
    },
    {
      title: t('reciters'),
      icon: <IconHeadphonesFilled />,
      href: RECITERS_URL,
      eventName: 'navigation_drawer_reciters',
    },
    {
      title: t('quran-apps'),
      icon: <IconApps />,
      href: APPS_URL,
      eventName: 'navigation_drawer_quran_apps',
    },
    {
      title: t('developers'),
      icon: <IconCode />,
      href: DEVELOPERS_URL,
      eventName: 'navigation_drawer_developers',
    },
  ];

  const handleItemClick = useCallback(
    (eventName: string) => {
      dispatch(setIsNavigationDrawerOpen(false));
      logButtonClick(eventName);
    },
    [dispatch],
  );

  return (
    <>
      {ITEMS.map((item) => (
        <NavigationDrawerItem
          key={item.eventName}
          title={item.title}
          icon={item.icon}
          href={item.href}
          onClick={() => handleItemClick(item.eventName)}
          isEvent={item.isEvent}
        />
      ))}
      <MoreMenuCollapsible
        onItemClick={handleItemClick}
        headerClassName={accordionHeaderClassName}
        headerLeftClassName={accordionHeaderLeftClassName}
        contentClassName={accordionContentClassName}
        itemTitleClassName={accordionItemTitleClassName}
      />
      <OurProjectsCollapsible
        onItemClick={handleItemClick}
        headerClassName={accordionHeaderClassName}
        headerLeftClassName={accordionHeaderLeftClassName}
        descriptionClassName={projectsDescClassName}
        contentClassName={accordionContentClassName}
        itemTitleClassName={accordionItemTitleClassName}
      />
    </>
  );
};

export default NavigationDrawerList;
