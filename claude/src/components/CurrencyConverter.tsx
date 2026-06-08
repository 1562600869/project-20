import { useState, useEffect, useCallback, useRef } from 'react'
import './CurrencyConverter.css'

const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'AUD', 'CAD', 'CHF',
  'HKD', 'SGD', 'KRW', 'INR', 'BRL', 'RUB', 'MXN', 'ZAR',
  'SEK', 'NOK', 'DKK', 'NZD', 'THB', 'TWD', 'MYR', 'PHP',
]

const CURRENCY_NAMES: Record<string, string> = {
  USD: '美元', EUR: '欧元', GBP: '英镑', JPY: '日元', CNY: '人民币',
  AUD: '澳元', CAD: '加元', CHF: '瑞士法郎', HKD: '港币', SGD: '新加坡元',
  KRW: '韩元', INR: '印度卢比', BRL: '巴西雷亚尔', RUB: '俄罗斯卢布',
  MXN: '墨西哥比索', ZAR: '南非兰特', SEK: '瑞典克朗', NOK: '挪威克朗',
  DKK: '丹麦克朗', NZD: '新西兰元', THB: '泰铢', TWD: '新台币',
  MYR: '马来西亚林吉特', PHP: '菲律宾比索',
}

interface ConversionResult {
  rate: number
  result: number
  from: string
  to: string
  amount: number
}

type Status = 'idle' | 'loading' | 'success' | 'error'

export default function CurrencyConverter() {
  const [amount, setAmount] = useState('')
  const [fromCurrency, setFromCurrency] = useState('USD')
  const [toCurrency, setToCurrency] = useState('CNY')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [conversion, setConversion] = useState<ConversionResult | null>(null)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [inputError, setInputError] = useState('')
  const abortControllerRef = useRef<AbortController | null>(null)

  // 监听网络状态
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // 验证输入
  const validateAmount = (value: string): boolean => {
    if (value === '') {
      setInputError('')
      return false
    }
    // 允许数字和小数点
    if (!/^\d*\.?\d*$/.test(value)) {
      setInputError('请输入有效的数字（仅支持数字和小数点）')
      return false
    }
    const num = parseFloat(value)
    if (isNaN(num)) {
      setInputError('请输入有效的数字')
      return false
    }
    if (num <= 0) {
      setInputError('金额必须大于 0')
      return false
    }
    if (num > 999999999999) {
      setInputError('金额超出有效范围')
      return false
    }
    setInputError('')
    return true
  }

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // 阻止非法字符输入（允许空字符串、数字、小数点）
    if (value !== '' && !/^\d*\.?\d*$/.test(value)) {
      setInputError('请输入有效的数字（仅支持数字和小数点）')
      return
    }
    setAmount(value)
    validateAmount(value)
  }

  // 交换币种
  const handleSwap = () => {
    setFromCurrency(toCurrency)
    setToCurrency(fromCurrency)
    setConversion(null)
  }

  // 调用汇率 API
  const fetchRate = useCallback(async () => {
    if (!validateAmount(amount)) return
    if (!isOnline) {
      setError('网络连接已断开，请检查网络后重试')
      setStatus('error')
      return
    }
    if (fromCurrency === toCurrency) {
      const num = parseFloat(amount)
      setConversion({ rate: 1, result: num, from: fromCurrency, to: toCurrency, amount: num })
      setStatus('success')
      return
    }

    // 取消上一次请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    const controller = new AbortController()
    abortControllerRef.current = controller

    setStatus('loading')
    setError('')

    try {
      const response = await fetch(
        `https://api.exchangerate-api.com/v4/latest/${fromCurrency}`,
        { signal: controller.signal }
      )

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('不支持的币种，请重新选择')
        } else if (response.status === 429) {
          throw new Error('请求过于频繁，请稍后再试')
        } else {
          throw new Error(`接口请求失败 (HTTP ${response.status})`)
        }
      }

      const data = await response.json()
      const rate = data.rates?.[toCurrency]

      if (rate === undefined) {
        throw new Error(`未找到 ${toCurrency} 的汇率数据`)
      }

      const num = parseFloat(amount)
      setConversion({
        rate,
        result: num * rate,
        from: fromCurrency,
        to: toCurrency,
        amount: num,
      })
      setStatus('success')
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return // 请求被取消，忽略
      }
      if (err instanceof TypeError && err.message.includes('fetch')) {
        setError('网络请求失败，请检查网络连接')
      } else if (err instanceof Error) {
        setError(err.message)
      } else {
        setError('发生未知错误，请稍后重试')
      }
      setStatus('error')
      setConversion(null)
    }
  }, [amount, fromCurrency, toCurrency, isOnline])

  // 组件卸载时取消请求
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [])

  const canConvert = amount !== '' && !inputError && isOnline

  return (
    <div className="converter-container">
      <h1 className="converter-title">货币换算器</h1>

      {!isOnline && (
        <div className="status-banner offline">
          网络已断开 — 请检查您的网络连接
        </div>
      )}

      <div className="converter-form">
        {/* 金额输入 */}
        <div className="form-group">
          <label htmlFor="amount">金额</label>
          <input
            id="amount"
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={handleAmountChange}
            placeholder="请输入金额"
            className={inputError ? 'input-error' : ''}
            autoComplete="off"
          />
          {inputError && <span className="error-hint">{inputError}</span>}
        </div>

        {/* 币种选择 */}
        <div className="currency-row">
          <div className="form-group">
            <label htmlFor="from-currency">源币种</label>
            <select
              id="from-currency"
              value={fromCurrency}
              onChange={(e) => {
                setFromCurrency(e.target.value)
                setConversion(null)
              }}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} - {CURRENCY_NAMES[c]}
                </option>
              ))}
            </select>
          </div>

          <button
            className="swap-btn"
            onClick={handleSwap}
            title="交换币种"
            aria-label="交换源币种和目标币种"
          >
            ⇄
          </button>

          <div className="form-group">
            <label htmlFor="to-currency">目标币种</label>
            <select
              id="to-currency"
              value={toCurrency}
              onChange={(e) => {
                setToCurrency(e.target.value)
                setConversion(null)
              }}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} - {CURRENCY_NAMES[c]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 转换按钮 */}
        <button
          className="convert-btn"
          onClick={fetchRate}
          disabled={!canConvert || status === 'loading'}
        >
          {status === 'loading' ? '换算中...' : '立即换算'}
        </button>
      </div>

      {/* 加载指示器 */}
      {status === 'loading' && (
        <div className="loading-indicator">
          <div className="spinner" />
          <span>正在获取汇率数据...</span>
        </div>
      )}

      {/* 错误提示 */}
      {status === 'error' && error && (
        <div className="status-banner error">
          <span>{error}</span>
          <button className="retry-btn" onClick={fetchRate}>
            重试
          </button>
        </div>
      )}

      {/* 转换结果 */}
      {status === 'success' && conversion && (
        <div className="result-card">
          <div className="result-from">
            {conversion.amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} {conversion.from}
          </div>
          <div className="result-arrow">↓</div>
          <div className="result-to">
            {conversion.result.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {conversion.to}
          </div>
          <div className="result-rate">
            汇率: 1 {conversion.from} = {conversion.rate.toFixed(4)} {conversion.to}
          </div>
        </div>
      )}
    </div>
  )
}
