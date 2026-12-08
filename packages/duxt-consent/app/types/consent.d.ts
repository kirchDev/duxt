declare global {
  interface DuxtConfig {
    /** The consent banner, from `@kirchdev/duxt-consent`. */
    consent?: {
      /** Days until the reader is asked again, after a yes and a no. Default 365. */
      renewAfterDays?: number;
    };
  }
}

export {};
