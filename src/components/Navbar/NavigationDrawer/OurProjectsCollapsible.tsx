/* eslint-disable i18next/no-literal-string */
import React from 'react';

import useTranslation from 'next-translate/useTranslation';

import NavigationDrawerItem from './NavigationDrawerItem';

import Collapsible from '@/dls/Collapsible/Collapsible';
import IconArrowRight from '@/icons/arrow-right.svg';
import IconCaretDown from '@/icons/caret-down.svg';
import IconSquareMore from '@/icons/square-more.svg';
import { logEvent } from '@/utils/eventLogger';

interface ProjectItem {
  title: string;
  href: string;
  eventName: string;
}

interface OurProjectsCollapsibleProps {
  onItemClick: (eventName: string) => void;
  headerClassName?: string;
  headerLeftClassName?: string;
  contentClassName?: string;
  itemTitleClassName?: string;
  descriptionClassName?: string;
}

const PROJECTS: ProjectItem[] = [
  {
    title: 'QuranAI.live Web Source (GitHub)',
    href: 'https://github.com/Yousif-GO/quran.com-frontend-next',
    eventName: 'navigation_drawer_project_quranai_web',
  },
  {
    title: 'Quran Teacher Android App (GitHub)',
    href: 'https://github.com/Yousif-GO/quran-teacher',
    eventName: 'navigation_drawer_project_quran_teacher_android',
  },
  {
    title: 'Open Quran ASR Models (Hugging Face)',
    href: 'https://huggingface.co/yousifgamalo/quran-asr-onnx',
    eventName: 'navigation_drawer_project_hf_asr',
  },
];

const OurProjectsCollapsible: React.FC<OurProjectsCollapsibleProps> = ({
  onItemClick,
  headerClassName,
  headerLeftClassName,
  contentClassName,
  itemTitleClassName,
  descriptionClassName,
}) => {
  const { t } = useTranslation('common');

  const onOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      logEvent('navigation_drawer_our_projects_collapsed');
      return;
    }
    logEvent('navigation_drawer_our_projects_expanded');
  };

  return (
    <Collapsible
      id="navigation-links-our-projects"
      headerClassName={headerClassName}
      headerLeftClassName={headerLeftClassName}
      title={
        <NavigationDrawerItem
          shouldKeepStyleWithoutHrefOnHover
          title={t('our-projects')}
          icon={<IconSquareMore />}
        />
      }
      suffix={<IconCaretDown />}
      shouldRotateSuffixOnToggle
      shouldSuffixTrigger
      onOpenChange={onOpenChange}
      data-testid="navigation-links-our-projects"
    >
      {({ isOpen }) => {
        if (!isOpen) return null;

        return (
          <div className={contentClassName}>
            <p className={descriptionClassName}>
              Free, ad-free, open-source, 100% on-device Quran memorization tools.
            </p>
            {PROJECTS.map((project) => (
              <NavigationDrawerItem
                key={project.eventName}
                title={project.title}
                titleClassName={itemTitleClassName}
                icon={<IconArrowRight />}
                href={project.href}
                isExternalLink
                onClick={() => onItemClick(project.eventName)}
              />
            ))}
          </div>
        );
      }}
    </Collapsible>
  );
};

export default OurProjectsCollapsible;
