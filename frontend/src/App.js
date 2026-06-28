import "@/App.css";
import { Toaster } from "sonner";
import NameTracker from "@/pages/NameTracker";

function App() {
  return (
    <div className="App min-h-screen bg-secondary/30">
      <NameTracker />
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            borderRadius: 0,
            border: "1px solid hsl(0 0% 88%)",
            fontFamily: "'Noto Sans Ethiopic', 'IBM Plex Mono', monospace",
            fontSize: "13px",
          },
        }}
      />
    </div>
  );
}

export default App;
