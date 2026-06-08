import { useState, useEffect, useCallback, useRef } from 'react'
import './CurrencyConverter.css'

/** 支持的币种列表 */
const SUPPORTED_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'AUD', 'CAD', 'CHF', 'HKD', 'SGD',
  'SEK', 'KRW', 'NOK', 'NZD', 'INR', 'MXN', 'TWD', 'ZAR', 'BRL', 'DKK',
  'PLN', 'THB', 'IDR', 'HUF', 'CZK', 'ILS', 'CLP', 'PHP', 'AED', 'SAR',
] as const

type Currency = typeof SUPPORTED_CURRENCIES[number]

/** 汇率缓存（避免重复请求） */
const rateCache = new Map<string, { rate: number; timestamp: number }>()
const CACHE_TTL = 5 * 60 * 1000 // 5分钟缓存

/** 请求状态 */
type FetchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; rate: number; result: number }
  | { status: 'error'; message: string }

/**
 * 校验输入金额是否合法
 * - 只允许数字和一个小数点
 * - 不能以多个零开头
 * - 不能为空
 */
function isValidAmount(value: string): boolean {
  if (value === '') return false
  return /^\d+(\.\d{0,2})?$/.test(value) && parseFloat(value) > 0
}

/**
 * 从免费汇率API获取汇率
 * 使用 open.er-api.com（无需API key）
 */
async function fetchExchangeRate(from: Currency, to: Currency): Promise<number> {
  const cacheKey = `${from}_${to}`
  const cached = rateCache.get(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.rate
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 10000) // 10秒超时

  try {
    const response = await fetch(
      `https://open.er-api.com/v6/latest/${from}`,
      { signal: controller.signal }
    )

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('请求过于频繁，请稍后再试')
      }
      throw new Error(`API 请求失败 (${response.status})`)
    }

    const data = await response.json()

    if (data.result !== 'success' || !data.rates) {
      throw new Error('API 返回数据格式异常')
    }

    const rate = data.rates[to]
    if (typeof rate !== 'number') {
      throw new Error(`不支持的币种: ${to}`)
    }

    rateCache.set(cacheKey, { rate, timestamp: Date.now() })
    return rate
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('请求超时，请检查网络后重试')
    }
    if (err instanceof TypeError && err.message === 'Failed to fetch') {
      throw new Error('网络连接失败，请检查网络设置')
    }
    throw err
  } finally {
    clearTimeout(timeoutId)
  }
}

export default function CurrencyConverter() {
  const [amount, setAmount] = useState('')
  const [fromCurrency, setFromCurrency] = useState<Currency>('USD')
  const [toCurrency, setToCurrency] = useState<Currency>('CNY')
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'idle' })
  const [isOnline, setIsOnline] = useState(navigator.onLine)

  // 用 ref 避免竞态：只有最新一次请求的结果才会被采用
  const requestIdRef = useRef(0)

  /** 执行汇率转换 */
  const convert = useCallback(async (amt: string, from: Currency, to: Currency) => {
    if (!isValidAmount(amt)) {
      setFetchState({ status: 'idle' })
      return
    }

    if (from === to) {
      setFetchState({ status: 'success', rate: 1, result: parseFloat(amt) })
      return
    }

    const currentRequestId = ++requestIdRef.current
    setFetchState({ status: 'loading' })

    try {
      const rate = await fetchExchangeRate(from, to)
      // 确保只有最新请求的结果被使用
      if (currentRequestId !== requestIdRef.current) return
      const result = parseFloat(amt) * rate
      setFetchState({ status: 'success', rate, result })
    } catch (err) {
      if (currentRequestId !== requestIdRef.current) return
      const message = err instanceof Error ? err.message : '未知错误'
      setFetchState({ status: 'error', message })
    }
  }, [])

  /** 输入金额变化时触发转换（防抖 300ms） */
  useEffect(() => {
    if (!isValidAmount(amount)) {
      setFetchState({ status: 'idle' })
      return
    }
    const timer = setTimeout(() => {
      convert(amount, fromCurrency, toCurrency)
    }, 300)
    return () => clearTimeout(timer)
  }, [amount, fromCurrency, toCurrency, convert])

  /** 监听网络状态 */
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

  /** 交换源/目标币种 */
  const handleSwap = () => {
    setFromCurrency(toCurrency)
    setToCurrency(fromCurrency)
  }

  /** 只允许输入数字和小数点 */
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    // 过滤非法字符：只保留数字和第一个小数点
    const filtered = raw.replace(/[^\d.]/g, '')
    const parts = filtered.split('.')
    const cleaned = parts.length > 2
      ? `${parts[0]}.${parts.slice(1).join('')}`
      : filtered
    setAmount(cleaned)
  }

  /** 手动刷新 */
  const handleRefresh = () => {
    // 清除缓存以强制重新请求
    const cacheKey = `${fromCurrency}_${toCurrency}`
    rateCache.delete(cacheKey)
    convert(amount, fromCurrency, toCurrency)
  }

  /** 格式化数字显示 */
  const formatNumber = (num: number): string => {
    return num.toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })
  }

  return (
    <div className="converter-container">
      <div className="converter-card">
        <h1 className="converter-title">💱 货币转换器</h1>

        {/* 网络状态提示 */}
        {!isOnline && (
          <div className="alert alert-warning">
            ⚠️ 网络已断开，请检查网络连接
          </div>
        )}

        {/* 金额输入 */}
        <div className="form-group">
          <label className="form-label">金额</label>
          <input
            type="text"
            inputMode="decimal"
            className="form-input"
            placeholder="请输入金额"
            value={amount}
            onChange={handleAmountChange}
          />
          {amount !== '' && !isValidAmount(amount) && (
            <p className="form-error">请输入有效的金额（正数，最多两位小数）</p>
          )}
        </div>

        {/* 币种选择 */}
        <div className="currency-row">
          <div className="form-group currency-select-group">
            <label className="form-label">从</label>
            <select
              className="form-select"
              value={fromCurrency}
              onChange={(e) => setFromCurrency(e.target.value as Currency)}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <button
            className="swap-btn"
            onClick={handleSwap}
            title="交换币种"
            aria-label="交换币种"
          >
            ⇄
          </button>

          <div className="form-group currency-select-group">
            <label className="form-label">到</label>
            <select
              className="form-select"
              value={toCurrency}
              onChange={(e) => setToCurrency(e.target.value as Currency)}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* 转换结果区域 */}
        <div className="result-area">
          {fetchState.status === 'loading' && (
            <div className="result-loading">
              <span className="spinner"></span>
              <span>正在获取最新汇率...</span>
            </div>
          )}

          {fetchState.status === 'error' && (
            <div className="alert alert-error">
              <p>❌ {fetchState.message}</p>
              <button className="retry-btn" onClick={handleRefresh}>
                重试
              </button>
            </div>
          )}

          {fetchState.status === 'success' && (
            <div className="result-success">
              <div className="result-main">
                <span className="result-amount">{amount} {fromCurrency}</span>
                <span className="result-equals">=</span>
                <span className="result-value">{formatNumber(fetchState.result)} {toCurrency}</span>
              </div>
              <div className="result-rate">
                1 {fromCurrency} = {fetchState.rate.toFixed(4)} {toCurrency}
                <button className="refresh-btn" onClick={handleRefresh} title="刷新汇率">
                  🔄
                </button>
              </div>
            </div>
          )}

          {fetchState.status === 'idle' && amount === '' && (
            <div className="result-placeholder">
              输入金额开始转换
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
