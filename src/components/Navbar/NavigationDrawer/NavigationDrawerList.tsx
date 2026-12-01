import React, { useCallback } from 'react';

import useTranslation from 'next-translate/useTranslation';
import { useDispatch } from 'react-redux';

import MoreMenuCollapsible from './MoreMenuCollapsible';
import NavigationDrawerItem from './NavigationDrawerItem';
import OurProjectsCollapsible from './OurProjectsCollapsible';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
import IconBookmarkFilled from '@/icons/bookmark_filled.svg';
import IconHeadphonesFilled from '@/icons/headphones-filled.svg';
import IconHome from '@/icons/home.svg';
import IconSchool from '@/icons/school.svg';
import { setIsNavigationDrawerOpen } from '@/redux/slices/navbar';
import { logButtonClick } from '@/utils/eventLogger';
import { RADIO_URL, RECITERS_URL } from '@/utils/navigation';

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

  const isArabic = lang.startsWith('ar');

  const ITEMS = [
    {
      title: isArabic ? 'وضع الأطفال — جزر التقدم' : 'Kids Mode — Progress Islands',
      icon: <CrescentIslandIcon size={20} />,
      href: '/',
      eventName: 'navigation_drawer_kids_mode',
      isEvent: true,
    },
    {
      title: isArabic ? 'المعلم التفاعلي (استمع وردد)' : 'Listen & Repeat Classroom',
      icon: <IconSchool />,
      href: '/kids/lesson?surah=1&ayah=1&mode=listen_repeat',
      eventName: 'navigation_drawer_classroom',
    },
    {
      title: isArabic ? 'الوضع العادي — المصحف الشريف' : 'Normal Quran Reader',
      icon: <IconHome />,
      href: '/quran',
      eventName: 'navigation_drawer_normal_reader',
    },
    {
      title: isArabic ? 'بطاقات المراجعة المتباعدة' : 'Memory Flashcards',
      icon: <IconBookmarkFilled />,
      href: '/flashcards',
      eventName: 'navigation_drawer_flashcards',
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
