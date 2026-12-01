import styles from './NavbarLogoWrapper.module.scss';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
/* eslint-disable i18next/no-literal-string */
import Link from '@/dls/Link/Link';

const NavbarLogoWrapper = () => (
  <Link href="/" className={styles.logoWrapper} title="QuranAI.live">
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        fontWeight: 800,
        fontSize: 18,
        letterSpacing: '-0.02em',
        color: 'var(--color-text-default)',
      }}
    >
      <CrescentIslandIcon size={24} />
      <span>
        QuranAI<span style={{ color: '#10b981' }}>.live</span>
      </span>
    </span>
  </Link>
);

export default NavbarLogoWrapper;
