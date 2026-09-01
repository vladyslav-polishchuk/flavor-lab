// Supported currencies (code + symbol). Keep in sync with the server-side list
// in `server/utils/schemas.ts` (SUPPORTED_CURRENCIES).
export interface CurrencyOption {
  code: string
  symbol: string
  label: string
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'GBP', symbol: '£', label: 'British Pound' },
  { code: 'PLN', symbol: 'zł', label: 'Polish Złoty' },
  { code: 'UAH', symbol: '₴', label: 'Ukrainian Hryvnia' },
]

/**
 * Currency formatting bound to the active house currency. Uses the active
 * i18n locale for number/symbol placement via `Intl.NumberFormat`.
 */
export function useCurrency() {
  const { currency } = useHouse()
  const { locale } = useI18n()

  const currencies = SUPPORTED_CURRENCIES

  // Symbol for the active currency (e.g. "$", "₴"), for rendering to the left
  // of an amount regardless of the locale's default symbol placement.
  const symbol = computed(
    () => currencies.find((c) => c.code === (currency.value || 'USD'))?.symbol ?? currency.value,
  )

  // Compact amount + left-aligned symbol, e.g. "$2.50" / "₴20".
  function formatAmount(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || Number.isNaN(amount)) return ''
    const rounded = Math.round(amount * 100) / 100
    // Trim trailing ".00" so whole numbers read cleanly (e.g. "₴20" not "₴20.00").
    const num = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
    return `${symbol.value}${num}`
  }

  // Round the amount up to a whole number with a left-aligned symbol, e.g.
  // "₴21" from 20.30. Used where a conservative, cents-free estimate reads
  // cleaner (recipe list cost badges).
  function formatAmountCeil(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || Number.isNaN(amount)) return ''
    return `${symbol.value}${Math.ceil(amount)}`
  }

  function format(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || Number.isNaN(amount)) return ''
    const code = currency.value || 'USD'
    try {
      return new Intl.NumberFormat(locale.value, {
        style: 'currency',
        currency: code,
        maximumFractionDigits: 2,
      }).format(amount)
    } catch {
      // Fallback if the runtime doesn't know the currency code.
      return `${amount.toFixed(2)} ${code}`
    }
  }

  return { currency, currencies, symbol, format, formatAmount, formatAmountCeil }
}
