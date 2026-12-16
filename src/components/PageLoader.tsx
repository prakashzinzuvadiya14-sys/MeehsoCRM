import { motion, useReducedMotion } from 'motion/react';

interface PageLoaderProps {
  label?: string;
}

export function PageLoader({ label = 'Preparing MeeshoLedger CRM...' }: PageLoaderProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      key="meesho-page-loader"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: shouldReduceMotion ? 0.1 : 0.35, ease: 'easeOut' } }}
      className="fixed inset-0 z-50 bg-[#F8F9FA] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="w-full max-w-xs flex flex-col items-center text-center space-y-5">
        <motion.div
          initial={shouldReduceMotion ? false : { scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center gap-3"
        >
          <span
            aria-hidden="true"
            className="w-11 h-11 rounded-xl bg-[#8B1E5C] text-white text-base font-bold inline-flex items-center justify-center shadow-sm"
          >
            M
          </span>
          <span className="font-display text-2xl font-bold tracking-tight text-slate-900">
            MeeshoLedger
          </span>
        </motion.div>

        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          {shouldReduceMotion ? (
            <div className="h-full w-2/3 bg-[#8B1E5C] rounded-full" />
          ) : (
            <motion.div
              className="h-full w-1/2 bg-[#8B1E5C] rounded-full"
              initial={{ x: '-100%' }}
              animate={{ x: '220%' }}
              transition={{
                repeat: Infinity,
                duration: 1.05,
                ease: 'easeInOut',
              }}
            />
          )}
        </div>

        <p className="text-xs font-medium text-slate-500">{label}</p>
      </div>
    </motion.div>
  );
}
