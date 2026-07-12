import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import History from "@/pages/History";
import Settings from "@/pages/Settings";
import ChartPage from "@/pages/ChartPage";
import Backtest from "@/pages/Backtest";
import ScanReport from "@/pages/ScanReport";

function App() {
  return (
    <div className="App" dir="rtl">
      <Toaster
        position="top-left"
        toastOptions={{
          style: { background: "#12161C", border: "1px solid #272A30", color: "#F3F4F6" },
        }}
      />
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/chart/:ticker" element={<ChartPage />} />
            <Route path="/report" element={<ScanReport />} />
            <Route path="/history" element={<History />} />
            <Route path="/backtest" element={<Backtest />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
