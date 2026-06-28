import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const client = axios.create({ baseURL: API });

export async function runOCR(file, onProgress) {
  const form = new FormData();
  form.append("file", file);
  const { data } = await client.post("/ocr", form, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
    },
    timeout: 180000,
  });
  return data;
}

export async function getDocuments(search) {
  const { data } = await client.get("/documents", { params: search ? { search } : {} });
  return data;
}

export async function getDocument(id) {
  const { data } = await client.get(`/documents/${id}`);
  return data;
}

export async function deleteDocument(id) {
  const { data } = await client.delete(`/documents/${id}`);
  return data;
}

export async function getStats() {
  const { data } = await client.get("/stats");
  return data;
}
