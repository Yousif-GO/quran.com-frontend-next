import React from 'react';

export enum FundraisingBannerContext {
  Homepage = 'homepage',
  QuranReader = 'quran_reader',
}

export enum FundraisingBannerLayout {
  Inline = 'inline',
  Floating = 'floating',
}

export interface HomepageFundraisingBannerProps {
  isDismissible?: boolean;
  context?: FundraisingBannerContext;
  analyticsSource?: string;
  analyticsParams?: Record<string, unknown>;
  layout?: FundraisingBannerLayout;
}

const HomepageFundraisingBanner: React.FC<HomepageFundraisingBannerProps> = () => null;

export default HomepageFundraisingBanner;
