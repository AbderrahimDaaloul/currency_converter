import { useState } from 'react'

const initialSources = [
  { id: crypto.randomUUID(), description: '', amount: '', currency: 'TND' },
]

const formatNumber = (value, maxDigits = 2) =>
  new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  }).format(value)

const normalizeCurrency = (value) => value.trim().toUpperCase()
const supportedCurrencies = ['TND', 'EUR']

function App() {
  const [fatherIncome, setFatherIncome] = useState('')
  const [fatherCurrency, setFatherCurrency] = useState('TND')
  const [motherIncome, setMotherIncome] = useState('')
  const [motherCurrency, setMotherCurrency] = useState('TND')
  const [sources, setSources] = useState(initialSources)

  const [rates, setRates] = useState(null)
  const [rateTimestamp, setRateTimestamp] = useState('')
  const [rateLoading, setRateLoading] = useState(false)
  const [rateError, setRateError] = useState('')

  const [summary, setSummary] = useState(null)
  const [calcError, setCalcError] = useState('')

  const fetchLiveRates = async () => {
    setRateLoading(true)
    setRateError('')

    try {
      const response = await fetch('https://open.er-api.com/v6/latest/TND')
      if (!response.ok) {
        throw new Error(`Rate service failed with status ${response.status}`)
      }

      const data = await response.json()
      if (data.result !== 'success' || !data.rates || typeof data.rates.EUR !== 'number') {
        throw new Error('Rate service returned invalid data')
      }

      setRates(data.rates)
      setRateTimestamp(data.time_last_update_utc ?? new Date().toISOString())
      return {
        ok: true,
        rates: data.rates,
        timestamp: data.time_last_update_utc ?? new Date().toISOString(),
      }
    } catch (error) {
      const message = error.message || 'Could not fetch exchange rates right now.'
      setRateError(message)
      return { ok: false }
    } finally {
      setRateLoading(false)
    }
  }

  const addSource = () => {
    setSources((current) => [
      ...current,
      { id: crypto.randomUUID(), description: '', amount: '', currency: 'TND' },
    ])
  }

  const removeSource = (id) => {
    setSources((current) => current.filter((source) => source.id !== id))
  }

  const updateSource = (id, field, value) => {
    setSources((current) =>
      current.map((source) => (source.id === id ? { ...source, [field]: value } : source)),
    )
  }

  const toTnd = (amount, currency, currentRates) => {
    const normalized = normalizeCurrency(currency)
    if (normalized === 'TND') {
      return amount
    }

    const rateFromTnd = currentRates[normalized]
    if (typeof rateFromTnd !== 'number' || rateFromTnd <= 0) {
      return null
    }

    return amount / rateFromTnd
  }

  const calculate = async () => {
    setCalcError('')
    setSummary(null)

    let currentRates = rates
    let currentTimestamp = rateTimestamp

    if (!currentRates) {
      const refreshed = await fetchLiveRates()
      if (!refreshed.ok) {
        setCalcError('Unable to calculate without a live exchange rate. Please refresh rates and try again.')
        return
      }
      currentRates = refreshed.rates
      currentTimestamp = refreshed.timestamp
    }

    if (!currentRates || typeof currentRates.EUR !== 'number') {
      setCalcError('Unable to calculate without a live exchange rate. Please refresh rates and try again.')
      return
    }

    const allIncomes = [
      {
        description: 'Father',
        amount: Number(fatherIncome),
        currency: fatherCurrency,
      },
      {
        description: 'Mother',
        amount: Number(motherIncome),
        currency: motherCurrency,
      },
      ...sources
        .filter((source) => source.description.trim() || source.amount !== '')
        .map((source) => ({
          description: source.description.trim() || 'Additional source',
          amount: Number(source.amount),
          currency: source.currency,
        })),
    ]

    const invalidAmount = allIncomes.find((income) => Number.isNaN(income.amount) || income.amount < 0)
    if (invalidAmount) {
      setCalcError(`Please enter a valid non-negative amount for ${invalidAmount.description}.`)
      return
    }

    const normalizedEntries = []
    for (const income of allIncomes) {
      const convertedTnd = toTnd(income.amount, income.currency, currentRates)
      if (convertedTnd === null) {
        setCalcError(
          `Currency ${normalizeCurrency(income.currency)} is not available in the live rate table.`,
        )
        return
      }

      normalizedEntries.push({
        description: income.description,
        enteredAmount: income.amount,
        enteredCurrency: normalizeCurrency(income.currency),
        tndAmount: convertedTnd,
      })
    }

    const totalTnd = normalizedEntries.reduce((sum, item) => sum + item.tndAmount, 0)
    const eurRate = currentRates.EUR
    const totalEur = totalTnd * eurRate

    setSummary({
      entries: normalizedEntries,
      totalTnd,
      eurRate,
      totalEur,
      timestamp: currentTimestamp || new Date().toISOString(),
    })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <header className="text-center mb-10">
          <p className="text-sm font-semibold text-indigo-600 uppercase tracking-wide mb-2">
            Family Financial Calculator
          </p>
          <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-3">
            Real-Time TND to EUR Family Income Converter
          </h1>
          <p className="text-gray-600 text-sm">Application made by Si Abderrahim Ing Daaloul</p>
        </header>

        <div className="grid md:grid-cols-2 gap-8">
          {/* Left Panel - Income Data */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4 pb-2 border-b-2 border-indigo-200">
              1) Gather Income Data
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Father annual income
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fatherIncome}
                  onChange={(event) => setFatherIncome(event.target.value)}
                  placeholder="Amount"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Currency
                </label>
                <select
                  value={fatherCurrency}
                  onChange={(event) => setFatherCurrency(event.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  {supportedCurrencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Mother annual income
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={motherIncome}
                  onChange={(event) => setMotherIncome(event.target.value)}
                  placeholder="Amount"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Currency
                </label>
                <select
                  value={motherCurrency}
                  onChange={(event) => setMotherCurrency(event.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  {supportedCurrencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <h3 className="text-lg font-semibold text-gray-800 mb-3">
              Other income sources (unlimited)
            </h3>
            
            <div className="space-y-4 mb-4">
              {sources.map((source, index) => (
                <div key={source.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                  <p className="text-sm font-medium text-gray-600 mb-3">Source {index + 1}</p>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Description
                      </label>
                      <input
                        value={source.description}
                        onChange={(event) => updateSource(source.id, 'description', event.target.value)}
                        placeholder="My salary, Brother Ahmed income, etc."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Annual amount
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={source.amount}
                        onChange={(event) => updateSource(source.id, 'amount', event.target.value)}
                        placeholder="Amount"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Currency
                      </label>
                      <select
                        value={source.currency}
                        onChange={(event) => updateSource(source.id, 'currency', event.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      >
                        {supportedCurrencies.map((currency) => (
                          <option key={currency} value={currency}>
                            {currency}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSource(source.id)}
                      disabled={sources.length === 1}
                      className="text-sm text-red-600 hover:text-red-700 disabled:text-gray-400 disabled:cursor-not-allowed"
                    >
                      Remove source
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addSource}
              className="w-full px-4 py-2 bg-indigo-100 text-indigo-700 rounded-lg hover:bg-indigo-200 transition-colors font-medium"
            >
              + Add another income source
            </button>
          </div>

          {/* Right Panel - Live Rate and Calculation */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4 pb-2 border-b-2 border-indigo-200">
              2) Live Rate and Calculation
            </h2>

            <div className="mb-6">
              <button
                type="button"
                onClick={calculate}
                disabled={rateLoading}
                className="w-full px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-semibold shadow-md disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {rateLoading ? 'Fetching live rates...' : 'Calculate total annual income in EUR'}
              </button>
            </div>

            {rateError && (
              <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg">
                Rate error: {rateError}
              </div>
            )}
            
            {calcError && (
              <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg">
                Calculation error: {calcError}
              </div>
            )}

            {summary && (
              <div className="mt-6 p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg border border-green-200">
                <h2 className="text-xl font-bold text-gray-800 mb-4 text-center">
                  FAMILY ANNUAL INCOME SUMMARY
                </h2>

                <h3 className="font-semibold text-gray-700 mb-2">Incomes entered:</h3>
                <ul className="space-y-1 mb-4">
                  {summary.entries.map((entry, index) => (
                    <li key={`${entry.description}-${index}`} className="text-gray-700">
                      {entry.description}: {formatNumber(entry.enteredAmount)} {entry.enteredCurrency}
                      {entry.enteredCurrency !== 'TND' && (
                        <span className="text-gray-500 text-sm"> (converted to {formatNumber(entry.tndAmount)} TND)</span>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="space-y-2 pt-3 border-t border-green-200">
                  <p className="text-lg">
                    <strong className="text-gray-800">Total in TND:</strong>{' '}
                    <span className="text-indigo-600 font-semibold">{formatNumber(summary.totalTnd)} TND</span>
                  </p>
                  <p className="text-sm text-gray-600">
                    <strong>Current exchange rate:</strong> 1 TND = {summary.eurRate.toFixed(5)} EUR
                    <br />
                    <span className="text-xs">(updated {summary.timestamp})</span>
                  </p>
                  <p className="text-xl mt-3 pt-2 border-t border-green-200">
                    <strong className="text-gray-800">Total in Euros:</strong>{' '}
                    <span className="text-green-600 font-bold text-2xl">
                      EUR {formatNumber(Number(summary.totalEur.toFixed(2)), 2)}
                    </span>
                  </p>
                  <p className="text-sm text-gray-500 italic mt-3">
                    Would you like to update any income amount or add/remove any source? Just tell me
                    what to change and I'll recalculate instantly.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default App