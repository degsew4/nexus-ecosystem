import { useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Radio, Play, Pause, Volume2, Loader2, AlertTriangle } from "lucide-react";
import { getRadio } from "@/lib/api";
import { cn } from "@/lib/utils";

function Equalizer() {
  return (
    <div className="flex items-end gap-0.5 h-4" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="eq-bar" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </div>
  );
}

export default function RadioBar() {
  const audioRef = useRef(null);
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [volume, setVolume] = useState(0.8);

  const { data: stations = [], isLoading } = useQuery({
    queryKey: ["radio"],
    queryFn: getRadio,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const select = async (st) => {
    const audio = audioRef.current;
    if (current?.id === st.id && playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    setError(false);
    setLoading(true);
    setCurrent(st);
    audio.src = st.stream;
    audio.volume = volume;
    try {
      await audio.play();
      setPlaying(true);
    } catch (err) {
      console.error("radio play failed", err);
      setError(true);
      setPlaying(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border-b border-border glass" data-testid="radio-bar">
      <audio
        ref={audioRef}
        onPlaying={() => { setPlaying(true); setLoading(false); }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoading(true)}
        onError={() => { setError(true); setLoading(false); setPlaying(false); }}
      />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center gap-3">
        <div className="flex items-center gap-2 shrink-0 text-primary">
          <Radio className="h-5 w-5 neon-text" />
          <span className="overline hidden sm:inline">RADIO</span>
        </div>

        {/* now playing */}
        <div className="flex items-center gap-2 shrink-0 min-w-0 max-w-[40%]">
          {current ? (
            <>
              {loading ? <Loader2 className="h-4 w-4 animate-spin text-primary" />
                : playing ? <Equalizer /> : <Pause className="h-4 w-4 text-muted-foreground" />}
              <span className="font-mono-data text-xs truncate" data-testid="now-playing">
                {current.flag} {current.name}
              </span>
              {error && <AlertTriangle className="h-3.5 w-3.5 text-destructive" title="stream error" />}
            </>
          ) : (
            <span className="font-mono-data text-xs text-muted-foreground truncate">
              {isLoading ? "በመጫን ላይ…" : "ጣቢያ ይምረጡ"}
            </span>
          )}
        </div>

        {/* volume */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <Volume2 className="h-4 w-4 text-muted-foreground" />
          <input type="range" min="0" max="1" step="0.05" value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-20 accent-[hsl(var(--primary))]" data-testid="radio-volume" />
        </div>

        {/* stations scroller */}
        <div className="flex-1 min-w-0 overflow-x-auto">
          <div className="flex items-center gap-2 w-max py-0.5">
            {stations.map((st) => {
              const active = current?.id === st.id;
              return (
                <button key={st.id} onClick={() => select(st)} data-testid="radio-station"
                  title={`${st.name} · ${st.country}`}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono-data whitespace-nowrap border transition-all duration-150",
                    active
                      ? "border-primary text-primary neon-border bg-primary/10"
                      : "border-border text-muted-foreground hover:text-foreground hover:border-primary/60"
                  )}>
                  <span>{st.flag}</span>
                  <span className="max-w-[140px] truncate">{st.name}</span>
                  {active && playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
