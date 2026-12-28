// Keep in sync with SUPPORTED_CURRENCIES in `server/utils/schemas.ts`.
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

export function useCurrency() {
  const { currency } = useHouse()
  const { locale } = useI18n()

  const currencies = SUPPORTED_CURRENCIES

  const symbol = computed(
    () => currencies.find((c) => c.code === (currency.value || 'USD'))?.symbol ?? currency.value,
  )

  function formatAmount(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || Number.isNaN(amount)) return ''
    const rounded = Math.round(amount * 100) / 100
    const num = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
    return `${symbol.value}${num}`
  }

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
