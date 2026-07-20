/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AIScreen } from './screens/AIScreen';
import { Dashboard } from './screens/Dashboard';
import { Customers } from './screens/Customers';
import { Inventory } from './screens/Inventory';
import { Settings } from './screens/Settings';
import { Sales, Purchases, History, JsonPreview } from './screens/Common';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  return (
    <Router>
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="ai" element={<AIScreen />} />
            <Route path="customers" element={<Customers />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="sales" element={<Sales />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="history" element={<History />} />
            <Route path="settings" element={<Settings />} />
            <Route path="json-preview" element={<JsonPreview />} />
          </Route>
        </Routes>
      </div>
    </Router>
  );
}


