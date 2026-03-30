import { motion, AnimatePresence } from "motion/react";
import { Zap, CheckCircle2, ArrowRight, BarChart3, Globe, MousePointer2, Users, X, TrendingUp } from "lucide-react";
import { useState, useEffect, ReactNode } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

import { db, auth, loginWithGoogle } from "./firebase";
import { collection, addDoc, serverTimestamp, query, orderBy, limit, getDocs, where, Timestamp } from "firebase/firestore";
import { onAuthStateChanged, User } from "firebase/auth";

export default function App() {
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminStats, setAdminStats] = useState<any>(null);
  const [userCountry, setUserCountry] = useState("Unknown");
  const [adminPassword, setAdminPassword] = useState("");
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminClickCount, setAdminClickCount] = useState(0);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Admin trigger logic
  const handleLogoClick = () => {
    const newCount = adminClickCount + 1;
    setAdminClickCount(newCount);
    
    if (newCount >= 3) {
      setShowAdmin(true);
      setAdminClickCount(0);
    } else {
      // Reset count after 1 second of inactivity
      const timer = setTimeout(() => {
        setAdminClickCount(0);
      }, 1000);
      return () => clearTimeout(timer);
    }
  };

  // Tracking
  useEffect(() => {
    const trackVisit = async () => {
      try {
        // Get country from IP lookup API
        const ipRes = await fetch("https://ipwho.is/");
        const ipData = await ipRes.json();
        const country = ipData.success ? ipData.country : "Unknown";
        setUserCountry(country);

        // Save to Firestore
        await addDoc(collection(db, "visits"), {
          timestamp: serverTimestamp(),
          country: country,
          ip: ipData.ip || "Unknown",
          userAgent: navigator.userAgent
        });
      } catch (e) {
        console.error("Tracking visit failed", e);
      }
    };
    trackVisit();
  }, []);

  const trackClick = async (buttonId: string) => {
    try {
      await addDoc(collection(db, "clicks"), {
        timestamp: serverTimestamp(),
        buttonId,
        country: userCountry
      });
    } catch (e) {
      console.error("Tracking click failed", e);
    }
  };

  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const fetchStats = async () => {
    // Check password first
    if (adminPassword.trim() !== "mzplus_admin_2025") {
      alert("Accès refusé. Mot de passe incorrect.");
      return;
    }

    // Then handle Google Auth for Firestore access
    if (!currentUser) {
      if (isLoggingIn) return;
      setIsLoggingIn(true);
      try {
        const user = await loginWithGoogle();
        if (user.email !== "equipemzplus@gmail.com") {
          alert("Accès refusé. Vous n'êtes pas l'administrateur autorisé.");
          await auth.signOut();
          setIsLoggingIn(false);
          return;
        }
      } catch (e) {
        // Error already handled in loginWithGoogle
        setIsLoggingIn(false);
        return;
      }
      setIsLoggingIn(false);
    }

    try {
      // Fetch data from Firestore
      const visitsSnap = await getDocs(collection(db, "visits"));
      const clicksSnap = await getDocs(collection(db, "clicks"));

      const visits = visitsSnap.docs.map(d => ({ ...d.data(), id: d.id }));
      const clicks = clicksSnap.docs.map(d => ({ ...d.data(), id: d.id }));

      // Process stats
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 7);

      const filterByDate = (items: any[], dateStr: string) => 
        items.filter(i => {
          const ts = i.timestamp?.toDate ? i.timestamp.toDate() : new Date(i.timestamp);
          return ts.toISOString().split('T')[0] === dateStr;
        });

      const filterAfterDate = (items: any[], date: Date) =>
        items.filter(i => {
          const ts = i.timestamp?.toDate ? i.timestamp.toDate() : new Date(i.timestamp);
          return ts >= date;
        });

      const stats = {
        total: { visits: visits.length, clicks: clicks.length },
        today: { 
          visits: filterByDate(visits, todayStr).length, 
          clicks: filterByDate(clicks, todayStr).length 
        },
        yesterday: { 
          visits: filterByDate(visits, yesterdayStr).length, 
          clicks: filterByDate(clicks, yesterdayStr).length 
        },
        week: { 
          visits: filterAfterDate(visits, weekAgo).length, 
          clicks: filterAfterDate(clicks, weekAgo).length 
        }
      };

      // Group by country
      const groupByCountry = (items: any[]) => {
        const groups: any = {};
        items.forEach(i => {
          groups[i.country] = (groups[i.country] || 0) + 1;
        });
        return Object.entries(groups).map(([country, count]) => ({ country, count })).sort((a: any, b: any) => b.count - a.count);
      };

      const visitsByCountry = groupByCountry(visits);
      const clicksByCountry = groupByCountry(clicks);

      // Recent visits
      const recentVisitsQuery = query(collection(db, "visits"), orderBy("timestamp", "desc"), limit(15));
      const recentVisitsSnap = await getDocs(recentVisitsQuery);
      const recentVisits = recentVisitsSnap.docs.map(d => {
        const data = d.data();
        return {
          country: data.country,
          timestamp: data.timestamp?.toDate ? data.timestamp.toDate().toISOString() : data.timestamp
        };
      });

      setAdminStats({
        ...stats,
        visitsByCountry,
        clicksByCountry,
        recentVisits,
        conversionRate: stats.total.visits > 0 ? ((stats.total.clicks / stats.total.visits) * 100).toFixed(2) : 0
      });
      setIsAdminAuthenticated(true);
    } catch (e) {
      console.error("Fetching stats failed", e);
      alert("Erreur lors de la récupération des données Firestore.");
    }
  };

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState("");

  const generateAIAnalysis = async () => {
    if (!adminStats) return;
    setIsAnalyzing(true);
    try {
      const prompt = `Analyse ces statistiques pour mon business MZ+ et donne-moi un rapport court et percutant en français :
      - Visites totales : ${adminStats.total.visits}
      - Clics totaux : ${adminStats.total.clicks}
      - Taux de conversion : ${adminStats.conversionRate}%
      - Visites aujourd'hui : ${adminStats.today.visits}
      - Pays les plus actifs : ${adminStats.visitsByCountry.slice(0, 3).map((v: any) => v.country).join(", ")}
      Donne des conseils pour améliorer les ventes.`;

      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, secret: adminPassword }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setAiAnalysis(data.analysis);
      }
    } catch (e) {
      console.error("AI Analysis failed", e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.2,
        delayChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
    },
  };

  const COLORS = ['#F5B300', '#FFD700', '#B8860B', '#DAA520', '#8B4513'];

  return (
    <div className="h-screen bg-brand-black text-white font-sans selection:bg-brand-gold selection:text-brand-black overflow-hidden flex flex-col relative">
      {/* Header */}
      <header className="w-full px-6 py-4 md:px-12 flex-shrink-0">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-xl font-bold tracking-tighter text-brand-gold select-none"
            onClick={handleLogoClick}
          >
            MZ+
          </motion.div>
          {/* Secret Admin Trigger (Double click logo) */}
          <div className="text-[8px] text-white/5 uppercase tracking-widest"></div>
        </div>
      </header>

      <main className="flex-grow flex flex-col justify-center px-6 md:px-12 overflow-hidden">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-3xl mx-auto flex flex-col items-center text-center w-full"
        >
          {/* Badge */}
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-gold/10 border border-brand-gold/20 text-brand-gold text-[10px] font-semibold tracking-widest uppercase mb-4"
          >
            <Zap size={10} className="fill-brand-gold" />
            SYSTÈME ELITE 2025
          </motion.div>

          {/* Main Title */}
          <motion.h1
            variants={itemVariants}
            className="text-2xl md:text-4xl lg:text-5xl font-black tracking-tight leading-tight mb-4 uppercase"
          >
            Génère jusqu'à <span className="text-brand-gold text-3xl md:text-5xl lg:text-6xl">1 million</span> par mois <br />
            avec ce business
          </motion.h1>

          {/* Video Section - Compact */}
          <motion.div
            variants={itemVariants}
            className="w-full max-w-2xl aspect-video rounded-xl overflow-hidden shadow-2xl shadow-brand-gold/5 border border-white/10 mb-6 relative"
          >
            <iframe
              className="w-full h-full"
              src="https://www.youtube.com/embed/XVgD44YUZs0?si=7ANIZbMyrvHcuFfJ"
              title="YouTube video player"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </motion.div>

          {/* CTA Button - Enhanced Visibility */}
          <motion.div variants={itemVariants} className="w-full max-w-sm">
            <motion.a
              href="https://taap.it/1EYTDy6"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackClick("main_cta")}
              animate={{ 
                scale: [1, 1.03, 1],
                boxShadow: [
                  "0 10px 15px -3px rgba(245, 179, 0, 0.2)",
                  "0 20px 25px -5px rgba(245, 179, 0, 0.4)",
                  "0 10px 15px -3px rgba(245, 179, 0, 0.2)"
                ]
              }}
              transition={{ 
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
              whileHover={{ scale: 1.05, backgroundColor: "#FFC107" }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center justify-center gap-3 w-full py-4 px-8 bg-brand-gold text-brand-black font-black text-base md:text-lg rounded-2xl shadow-2xl transition-colors duration-300 group uppercase tracking-tight border-2 border-brand-gold/50"
            >
              COMMENCER MAINTENANT
              <ArrowRight size={22} className="transition-transform duration-300 group-hover:translate-x-2" />
            </motion.a>
          </motion.div>

          {/* Advantages - Very minimal */}
          <motion.div
            variants={itemVariants}
            className="flex justify-center gap-4 mt-6 opacity-40"
          >
            {[
              "Paiement mobile",
              "Revenus réels",
              "Automatisé",
            ].map((advantage) => (
              <div
                key={advantage}
                className="flex items-center gap-1 text-[10px] font-medium"
              >
                <CheckCircle2 size={12} className="text-brand-gold" />
                {advantage}
              </div>
            ))}
          </motion.div>
        </motion.div>
      </main>

      {/* Admin Dashboard Overlay */}
      <AnimatePresence>
        {showAdmin && (
          <motion.div
            initial={{ opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "100%" }}
            className="fixed inset-0 z-[100] bg-brand-black flex flex-col overflow-y-auto"
          >
            <div className="p-6 border-b border-white/10 flex justify-between items-center bg-zinc-900/50 sticky top-0 backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <BarChart3 className="text-brand-gold" />
                <h2 className="text-xl font-bold uppercase tracking-tighter">Admin Dashboard MZ+</h2>
              </div>
              <button 
                onClick={() => setShowAdmin(false)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {!isAdminAuthenticated ? (
              <div className="flex-grow flex items-center justify-center p-6">
                <div className="max-w-sm w-full space-y-4 text-center">
                  <div className="w-16 h-16 bg-brand-gold/10 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Zap className="text-brand-gold" size={32} />
                  </div>
                  <h3 className="text-2xl font-bold">Accès Restreint</h3>
                  <p className="text-white/60 text-sm">Entrez le mot de passe et connectez-vous avec Google pour voir les stats.</p>
                  <input 
                    type="password" 
                    placeholder="Mot de passe"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-brand-gold transition-colors"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchStats()}
                  />
                  <button 
                    onClick={fetchStats}
                    disabled={isLoggingIn}
                    className="w-full bg-brand-gold text-brand-black font-bold py-3 rounded-xl hover:bg-brand-gold/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isLoggingIn ? "CONNEXION..." : (currentUser ? "VOIR LES STATS" : "DÉVERROUILLER AVEC GOOGLE")}
                  </button>
                  {currentUser && (
                    <p className="text-[10px] text-emerald-400">Connecté en tant que : {currentUser.email}</p>
                  )}
                </div>
              </div>
            ) : adminStats ? (
              <div className="p-6 max-w-7xl mx-auto w-full space-y-8">
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard icon={<Users size={20}/>} label="Visites Totales" value={adminStats.total.visits} color="text-blue-400" />
                  <StatCard icon={<MousePointer2 size={20}/>} label="Clics CTA" value={adminStats.total.clicks} color="text-brand-gold" />
                  <StatCard icon={<TrendingUp size={20}/>} label="Taux de Conv." value={`${adminStats.conversionRate}%`} color="text-emerald-400" />
                  <StatCard icon={<Globe size={20}/>} label="Pays Actifs" value={adminStats.visitsByCountry.length} color="text-purple-400" />
                </div>

                {/* Periodic Reports */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-4 flex flex-col gap-1">
                    <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Aujourd'hui</p>
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-xl font-black text-white">{adminStats.today.visits}</p>
                        <p className="text-[9px] text-white/30">Visites</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-black text-brand-gold">{adminStats.today.clicks}</p>
                        <p className="text-[9px] text-white/30">Clics</p>
                      </div>
                    </div>
                  </div>
                  <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-4 flex flex-col gap-1">
                    <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Hier</p>
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-xl font-black text-white">{adminStats.yesterday.visits}</p>
                        <p className="text-[9px] text-white/30">Visites</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-black text-brand-gold">{adminStats.yesterday.clicks}</p>
                        <p className="text-[9px] text-white/30">Clics</p>
                      </div>
                    </div>
                  </div>
                  <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-4 flex flex-col gap-1">
                    <p className="text-[10px] text-white/40 uppercase tracking-widest font-bold">7 Derniers Jours</p>
                    <div className="flex justify-between items-end">
                      <div>
                        <p className="text-xl font-black text-white">{adminStats.week.visits}</p>
                        <p className="text-[9px] text-white/30">Visites</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-black text-brand-gold">{adminStats.week.clicks}</p>
                        <p className="text-[9px] text-white/30">Clics</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* AI Analysis Section */}
                <div className="bg-brand-gold/5 border border-brand-gold/20 rounded-2xl p-6">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <Zap size={18} className="text-brand-gold" />
                      Rapport d'Analyse IA
                    </h3>
                    <button 
                      onClick={generateAIAnalysis}
                      disabled={isAnalyzing}
                      className="px-4 py-2 bg-brand-gold text-brand-black text-xs font-bold rounded-lg hover:bg-brand-gold/90 transition-colors disabled:opacity-50"
                    >
                      {isAnalyzing ? "ANALYSE EN COURS..." : "GÉNÉRER RAPPORT"}
                    </button>
                  </div>
                  
                  {aiAnalysis ? (
                    <div className="prose prose-invert max-w-none text-sm text-white/80 leading-relaxed whitespace-pre-wrap">
                      {aiAnalysis}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-white/40 text-sm italic">
                      Cliquez sur le bouton pour générer une analyse intelligente de vos performances.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Visits by Country Chart */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                    <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
                      <Globe size={18} className="text-brand-gold" />
                      Visites par Pays
                    </h3>
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={adminStats.visitsByCountry}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                          <XAxis dataKey="country" stroke="#ffffff40" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis stroke="#ffffff40" fontSize={12} tickLine={false} axisLine={false} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #ffffff10', borderRadius: '12px' }}
                            itemStyle={{ color: '#F5B300' }}
                          />
                          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                            {adminStats.visitsByCountry.map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Clicks by Country Chart */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                    <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
                      <MousePointer2 size={18} className="text-brand-gold" />
                      Conversion par Pays
                    </h3>
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={adminStats.clicksByCountry}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="count"
                            nameKey="country"
                          >
                            {adminStats.clicksByCountry.map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #ffffff10', borderRadius: '12px' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Recent Activity */}
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                  <h3 className="text-lg font-bold mb-6">Activité Récente</h3>
                  <div className="space-y-4">
                    {adminStats.recentVisits.map((visit: any, i: number) => (
                      <div key={i} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-xs font-bold text-brand-gold">
                            {visit.country.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium">{visit.country}</p>
                            <p className="text-[10px] text-white/40">{new Date(visit.timestamp).toLocaleString()}</p>
                          </div>
                        </div>
                        <div className="text-[10px] px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-400 font-bold uppercase tracking-widest">
                          Visite
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-grow flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-gold"></div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Background decoration */}
      <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-brand-gold/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-brand-gold/5 blur-[120px] rounded-full" />
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: ReactNode, label: string, value: any, color: string }) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col gap-2">
      <div className={`p-2 rounded-lg bg-white/5 w-fit ${color}`}>
        {icon}
      </div>
      <p className="text-white/40 text-xs font-medium uppercase tracking-widest">{label}</p>
      <p className="text-2xl font-black">{value}</p>
    </div>
  );
}
