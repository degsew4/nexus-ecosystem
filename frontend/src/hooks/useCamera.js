import { useRef, useState, useCallback, useEffect } from "react";

export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [active, setActive] = useState(false);
  const [facing, setFacing] = useState("environment");
  const [error, setError] = useState(null);
  const [caps, setCaps] = useState({ torch: false, zoom: null });
  const [torchOn, setTorchOn] = useState(false);
  const [zoom, setZoomState] = useState(1);

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setTorchOn(false);
  }, []);

  const start = useCallback(async (face) => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const f = face || facing;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: f }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
      setFacing(f);
      setError(null);
      const track = stream.getVideoTracks()[0];
      const c = track.getCapabilities ? track.getCapabilities() : {};
      setCaps({
        torch: !!c.torch,
        zoom: c.zoom ? { min: c.zoom.min, max: c.zoom.max, step: c.zoom.step || 0.1 } : null,
      });
      if (c.zoom) setZoomState(track.getSettings().zoom || c.zoom.min);
    } catch (err) {
      setError(err?.message || "camera error");
      setActive(false);
    }
  }, [facing]);

  const switchCamera = useCallback(
    () => start(facing === "environment" ? "user" : "environment"),
    [facing, start]
  );

  const applyAdvanced = useCallback(async (constraint) => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try { await track.applyConstraints({ advanced: [constraint] }); } catch (e) { console.error("constraint failed", e); }
  }, []);

  const toggleTorch = useCallback(async () => {
    const next = !torchOn;
    await applyAdvanced({ torch: next });
    setTorchOn(next);
  }, [torchOn, applyAdvanced]);

  const setZoom = useCallback(async (z) => {
    setZoomState(z);
    await applyAdvanced({ zoom: z });
  }, [applyAdvanced]);

  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.95);
  }, []);

  useEffect(() => () => stop(), [stop]);

  return { videoRef, active, facing, error, caps, torchOn, zoom, start, stop, switchCamera, toggleTorch, setZoom, capture };
}
