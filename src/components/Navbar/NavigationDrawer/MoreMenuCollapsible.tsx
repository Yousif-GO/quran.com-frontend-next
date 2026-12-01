/* eslint-disable i18next/no-literal-string */
import React from 'react';

import useTranslation from 'next-translate/useTranslation';

import NavigationDrawerItem from './NavigationDrawerItem';

import Collapsible from '@/dls/Collapsible/Collapsible';
import IconArrowRight from '@/icons/arrow-right.svg';
import IconCaretDown from '@/icons/caret-down.svg';
import IconSquareMore from '@/icons/square-more.svg';
import { logEvent } from '@/utils/eventLogger';
import { ABOUT_US_URL } from '@/utils/navigation';

interface MenuItem {
  title: string;
  icon: React.ReactNode;
  href: string;
  eventName: string;
  isExternalLink?: boolean;
}

interface MoreMenuCollapsibleProps {
  headerClassName?: string;
  headerLeftClassName?: string;
  contentClassName?: string;
  itemTitleClassName?: string;
  onItemClick: (eventName: string) => void;
}

const MENUS: MenuItem[] = [
  {
    title: 'About & Open-Source Credits',
    icon: <IconArrowRight />,
    href: ABOUT_US_URL,
    eventName: 'navigation_drawer_about',
  },
  {
    title: 'Privacy (100% On-Device)',
    icon: <IconArrowRight />,
    href: '/privacy',
    eventName: 'navigation_drawer_privacy',
  },
  {
    title: 'Contact & Issues (GitHub)',
    icon: <IconArrowRight />,
    href: 'https://github.com/Yousif-GO/quran.com-frontend-next/issues',
    eventName: 'navigation_drawer_feedback',
    isExternalLink: true,
  },
];

const MoreMenuCollapsible: React.FC<MoreMenuCollapsibleProps> = ({
  headerClassName,
  headerLeftClassName,
  contentClassName,
  itemTitleClassName,
  onItemClick,
}) => {
  const { t } = useTranslation('common');

  const onOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      logEvent('navigation_drawer_more_menu_collapsed');
      return;
    }
    logEvent('navigation_drawer_more_menu_expanded');
  };

  return (
    <Collapsible
      headerClassName={headerClassName}
      headerLeftClassName={headerLeftClassName}
      title={
        <NavigationDrawerItem
          shouldKeepStyleWithoutHrefOnHover
          title={t('more')}
          icon={<IconSquareMore />}
        />
      }
      suffix={<IconCaretDown />}
      shouldRotateSuffixOnToggle
      shouldSuffixTrigger
      onOpenChange={onOpenChange}
      data-testid="quick-links"
    >
      {({ isOpen }) => {
        if (!isOpen) return null;

        return (
          <div className={contentClassName}>
            {MENUS.map((menu) => (
              <NavigationDrawerItem
                key={menu.eventName}
                title={menu.title}
                titleClassName={itemTitleClassName}
                icon={menu.icon}
                href={menu.href}
                onClick={() => onItemClick(menu.eventName)}
                isExternalLink={menu.isExternalLink}
              />
            ))}
          </div>
        );
      }}
    </Collapsible>
  );
};

export default MoreMenuCollapsible;
