/* eslint-disable @typescript-eslint/no-unused-vars */
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

import SliceName from '@/redux/types/SliceName';

export type FundraisingBannerState = {
  isHomepageBannerVisible: boolean;
  isQuranReaderBannerVisible: boolean;
  isQuranReaderFloatingBannerVisible: boolean;
};

const initialState: FundraisingBannerState = {
  isHomepageBannerVisible: false,
  isQuranReaderBannerVisible: false,
  isQuranReaderFloatingBannerVisible: false,
};

export const fundraisingBannerSlice = createSlice({
  name: SliceName.FUNDRAISING_BANNER,
  initialState,
  reducers: {
    setIsHomepageBannerVisible: (
      state: FundraisingBannerState,
      action: PayloadAction<boolean>,
    ) => ({
      ...state,
      isHomepageBannerVisible: false,
    }),
    setIsQuranReaderBannerVisible: (
      state: FundraisingBannerState,
      action: PayloadAction<boolean>,
    ) => ({
      ...state,
      isQuranReaderBannerVisible: false,
    }),
    setIsQuranReaderFloatingBannerVisible: (
      state: FundraisingBannerState,
      action: PayloadAction<boolean>,
    ) => ({
      ...state,
      isQuranReaderFloatingBannerVisible: false,
    }),
  },
});

export const {
  setIsHomepageBannerVisible,
  setIsQuranReaderBannerVisible,
  setIsQuranReaderFloatingBannerVisible,
} = fundraisingBannerSlice.actions;

export const selectIsHomepageBannerVisible = () => false;

export const selectIsQuranReaderBannerVisible = () => false;

export const selectIsQuranReaderFloatingBannerVisible = () => false;

export default fundraisingBannerSlice.reducer;
