// The chart on the screen, kept while the page is loaded again in another language. Only for this tab, and only once.
const KEY = 'chronos.chart-to-reopen'

export function keepChart(chart) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(chart))
  } catch {
    // Storage is turned off: the page opens as usual.
  }
}

export function takeChart() {
  try {
    const chart = JSON.parse(sessionStorage.getItem(KEY))
    sessionStorage.removeItem(KEY)
    return chart
  } catch {
    return null
  }
}
