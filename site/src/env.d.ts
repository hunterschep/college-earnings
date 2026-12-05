interface ImportMetaEnv {
  /** "1" when the app stack is deployed: sign-in and the account page work. */
  readonly PUBLIC_ACCOUNTS?: string;
  /** "1" to send anonymous analytics to /api/events. */
  readonly PUBLIC_ANALYTICS?: string;
  /** "1" to render ad slots and ask for ad consent. Off unless set. */
  readonly PUBLIC_ADS?: string;
  /** AdSense publisher id (ca-pub-...), used by ad slots and ads.txt. */
  readonly PUBLIC_ADSENSE_CLIENT?: string;
  /** AdSense responsive ad unit id used by every slot. */
  readonly PUBLIC_ADSENSE_SLOT?: string;
}

declare const __BUILD_ID__: string;
