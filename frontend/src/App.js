import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/contexts/AuthContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import Shell from "@/components/Shell";
import NameTracker from "@/pages/NameTracker";
import Login from "@/pages/Login";
import Settings from "@/pages/Settings";
import Trash from "@/pages/Trash";

function App() {
  return (
    <SettingsProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<Shell><NameTracker /></Shell>} />
            <Route path="/settings" element={<Shell><Settings /></Shell>} />
            <Route path="/trash" element={<Shell><Trash /></Shell>} />
          </Routes>
          <Toaster
            position="bottom-right"
            toastOptions={{
              style: {
                borderRadius: 0,
                border: "1px solid hsl(var(--border))",
                background: "hsl(var(--card))",
                color: "hsl(var(--foreground))",
                fontFamily: "'Share Tech Mono', 'Noto Sans Ethiopic', monospace",
                fontSize: "13px",
              },
            }}
          />
        </BrowserRouter>
      </AuthProvider>
    </SettingsProvider>
  );
}

export default App;
