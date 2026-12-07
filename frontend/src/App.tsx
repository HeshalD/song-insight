import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { Layout } from "@/components/Layout"
import { ResultsPage } from "@/pages/ResultsPage"
import { UploadPage } from "@/pages/UploadPage"

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<UploadPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
