// Мінімальні типи Google Identity Services (https://accounts.google.com/gsi/client)
export {}

declare global {
  interface GoogleCredentialResponse {
    credential: string
    select_by?: string
  }

  interface GoogleIdConfiguration {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    auto_select?: boolean
    cancel_on_tap_outside?: boolean
    ux_mode?: 'popup' | 'redirect'
    /** Для ux_mode: 'redirect' — куди Google надішле форму з credential (Authorized redirect URI). */
    login_uri?: string
    /** Потрапляє в ID token: SPA звіряє його після redirect-входу. */
    nonce?: string
    /** Safari/Firefox з ITP: Google показує свій UX замість One Tap. */
    itp_support?: boolean
  }

  interface GoogleButtonConfiguration {
    type?: 'standard' | 'icon'
    theme?: 'outline' | 'filled_blue' | 'filled_black'
    size?: 'large' | 'medium' | 'small'
    text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
    shape?: 'rectangular' | 'pill' | 'circle' | 'square'
    width?: number
    locale?: string
  }

  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: GoogleIdConfiguration): void
          renderButton(parent: HTMLElement, options: GoogleButtonConfiguration): void
          disableAutoSelect(): void
        }
      }
    }
  }
}
