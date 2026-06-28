import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const http = axios.create({ baseURL: API, withCredentials: true });

// ---- auth ----
export const authMe = () => http.get("/auth/me").then((r) => r.data.user);
export const authLogin = (email, password) =>
  http.post("/auth/login", { email, password }).then((r) => r.data.user);
export const authRegister = (email, password, name) =>
  http.post("/auth/register", { email, password, name }).then((r) => r.data.user);
export const authLogout = () => http.post("/auth/logout").then((r) => r.data);

// ---- records ----
export const getRecords = (search) =>
  http.get("/v1/records", { params: search ? { search } : {} }).then((r) => r.data);
export const getRecord = (id) => http.get(`/v1/records/${id}`).then((r) => r.data);
export const createRecord = (body) => http.post("/v1/records", body).then((r) => r.data);
export const updateRecord = (id, patch) => http.patch(`/v1/records/${id}`, patch).then((r) => r.data);
export const deleteRecord = (id) => http.delete(`/v1/records/${id}`).then((r) => r.data);
export const getStats = () => http.get("/v1/stats").then((r) => r.data);

export const exportRecords = (format) =>
  http.get("/v1/export", { params: { format }, responseType: "blob" }).then((r) => {
    const dispo = r.headers["content-disposition"] || "";
    const m = dispo.match(/filename="?([^"]+)"?/);
    const filename = m ? m[1] : `ayine.${format}`;
    const url = window.URL.createObjectURL(new Blob([r.data]));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  });

export const uploadDocument = (file, onProgress) => {
  const form = new FormData();
  form.append("file", file, "capture.jpg");
  form.append("source_type", "camera");
  return http
    .post("/v1/documents/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 180000,
      onUploadProgress: (e) => onProgress && e.total && onProgress(Math.round((e.loaded / e.total) * 100)),
    })
    .then((r) => r.data);
};

export const scanDocuments = (blobs, onProgress) => {
  const form = new FormData();
  blobs.forEach((b, i) => form.append("files", b, `scan_${i + 1}.jpg`));
  form.append("source_type", "camera");
  return http
    .post("/v1/documents/scan", form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 300000,
      onUploadProgress: (e) => onProgress && e.total && onProgress(Math.round((e.loaded / e.total) * 100)),
    })
    .then((r) => r.data);
};

export const setRecordPhoto = (id, file) => {
  const form = new FormData();
  form.append("file", file);
  return http.post(`/v1/records/${id}/photo`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  }).then((r) => r.data);
};

// ---- trash ----
export const getTrash = () => http.get("/v1/trash").then((r) => r.data);
export const restoreRecord = (id) => http.post(`/v1/trash/${id}/restore`).then((r) => r.data);
export const purgeRecord = (id) => http.delete(`/v1/trash/${id}`).then((r) => r.data);
export const emptyTrash = () => http.delete("/v1/trash").then((r) => r.data);

// ---- radio ----
export const getRadio = () => http.get("/v1/radio/stations").then((r) => r.data.stations);
