import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const api = {
  watchlist: () => axios.get(`${API}/watchlist`).then((r) => r.data),
  addTicker: (ticker) => axios.post(`${API}/watchlist`, { ticker }).then((r) => r.data),
  removeTicker: (ticker) => axios.delete(`${API}/watchlist/${ticker}`).then((r) => r.data),
  stocks: () => axios.get(`${API}/stocks`).then((r) => r.data),
  chart: (ticker) => axios.get(`${API}/chart/${ticker}`).then((r) => r.data),
  scan: () => axios.post(`${API}/scan`).then((r) => r.data),
  scans: () => axios.get(`${API}/scans`).then((r) => r.data),
  scanById: (id) => axios.get(`${API}/scans/${id}`).then((r) => r.data),
  signals: (params = {}) => axios.get(`${API}/signals`, { params }).then((r) => r.data),
  executeSignal: (id) => axios.post(`${API}/signals/${id}/execute`).then((r) => r.data),
  closeSignal: (id) => axios.post(`${API}/signals/${id}/close`, {}).then((r) => r.data),
  dismissSignal: (id) => axios.post(`${API}/signals/${id}/dismiss`).then((r) => r.data),
  stats: () => axios.get(`${API}/history/stats`).then((r) => r.data),
  backtest: (params) => axios.get(`${API}/backtest`, { params, timeout: 180000 }).then((r) => r.data),
  schedulerStatus: () => axios.get(`${API}/scheduler/status`).then((r) => r.data),
  settings: () => axios.get(`${API}/settings`).then((r) => r.data),
  saveSettings: (body) => axios.put(`${API}/settings`, body).then((r) => r.data),
};

export const TIER_LABELS = { strong: "חזק", med: "בינוני", weak: "חלש" };
export const TYPE_LABELS = { buy: "קנייה", sell: "מכירה" };
export const STATUS_LABELS = { active: "פעיל", executed: "בוצע", closed: "סגור", dismissed: "בוטל" };
export const SCAN_LABELS = { manual: "ידני", pre_open: "לפני פתיחה", pre_close: "לפני סגירה" };
