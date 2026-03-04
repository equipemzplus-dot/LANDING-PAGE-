import { motion } from "motion/react";
import { Zap, CheckCircle2, ArrowRight } from "lucide-react";

export default function App() {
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

  return (
    <div className="h-screen bg-brand-black text-white font-sans selection:bg-brand-gold selection:text-brand-black overflow-hidden flex flex-col">
      {/* Header */}
      <header className="w-full px-6 py-4 md:px-12 flex-shrink-0">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-xl font-bold tracking-tighter text-brand-gold"
          >
            MZ+
          </motion.div>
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

      {/* Background decoration */}
      <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-brand-gold/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-brand-gold/5 blur-[120px] rounded-full" />
      </div>
    </div>
  );
}
