import { Cpu, HeartHandshake, BadgeCheck, ShieldCheck, Milestone, Landmark, HelpCircle } from 'lucide-react';
import { motion } from 'motion/react';

export default function Features() {

  return (
    <section className="py-20 bg-white" id="features-section">
      <div className="max-w-7xl mx-auto px-6 md:px-16">
        
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-brand-dark mb-4">
            Renting made simple
          </h2>
          <p className="text-base text-brand-dark-text leading-relaxed">
            We check landlords and listings, so you can rent with confidence.
          </p>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Card 1: Smart Matching (8 columns) */}
          <div className="md:col-span-8 bg-brand-light-blue rounded-2xl p-6 md:p-8 flex flex-col md:flex-row gap-8 items-center overflow-hidden border border-brand-border/40 hover:shadow-md transition-all duration-300">
            <div className="flex-1 space-y-4">
              <div className="w-12 h-12 bg-brand-primary/10 rounded-xl flex items-center justify-center text-brand-primary">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="text-xl md:text-2xl font-bold text-brand-dark tracking-tight">
                Smart Matching
              </h3>
              <p className="text-sm md:text-base text-brand-dark-text leading-relaxed">
                Tell us your budget, area and needs. After you log in, we show you the homes that fit you best.
              </p>
            </div>
            
            <div className="flex-1 relative w-full h-48 md:h-60 rounded-xl overflow-hidden shadow-md">
              <img
                className="w-full h-full object-cover rounded-xl transform hover:scale-105 transition-transform duration-700"
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuBKAo70H-REMOqE2lj0YYmsSgIZVd_WVArzJ1SPeWU52yMQf1sVYtGXuQ5UkRMS8poQ4HCUUffn5m0LiMfocB9APX9idN6kBQH5lWuLOcmWiq105qCQl_r2NjIc1dnzEfnrG1qxE0KT22H8BOgoqpAHpstQFWIBT1NGRTQLtlyLAQsqoEg62YOTUvtjeirug_fhmJB8XIwHWer60GjX2RT8tooyrbQPmnpEPSMrR5r3a3d0CJFKKtXQC_rzjbx1fj4oKB8CewrJimQ"
                alt="Glowing data connection nodes grid"
              />
            </div>
          </div>

          {/* Card 2: Stability Score (4 columns) */}
          <div className="md:col-span-4 bg-brand-yellow rounded-2xl p-6 md:p-8 flex flex-col justify-between border border-[#eab308]/20 hover:shadow-md transition-all duration-300">
            <div>
              <div className="w-12 h-12 bg-[#574500]/10 rounded-xl flex items-center justify-center text-[#574500]">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <h3 className="text-[20px] font-bold mt-4 mb-2 text-[#4e3d00] tracking-tight">
                Stability Score
              </h3>
              <p className="text-xs md:text-sm text-[#574500] leading-relaxed">
                Each home gets a score out of 100. A higher score means a safer rental. It is worked out automatically from three checks:
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {['Verified listing', 'Fair deposit', 'Tenant reviews'].map((check) => (
                <span
                  key={check}
                  className="inline-flex items-center gap-1 bg-white/50 border border-white/60 text-[#4e3d00] text-xs font-semibold px-2.5 py-1 rounded-full"
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {check}
                </span>
              ))}
            </div>
          </div>

          {/* Card 3: Trusted Rentals (4 columns) */}
          <div className="md:col-span-4 bg-brand-primary text-white rounded-2xl p-6 md:p-8 flex flex-col justify-between shadow-lg hover:shadow-xl transition-all duration-300 border border-brand-primary/20">
            <div className="space-y-4">
              <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center text-white/90">
                <BadgeCheck className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold tracking-tight">
                Trusted Rentals
              </h3>
              <p className="text-xs md:text-sm text-white/80 leading-relaxed">
                Look for the Verified badge. It means the listing has been checked, so what you see is what you get.
              </p>
            </div>

            <div className="mt-8 pt-4 border-t border-white/10 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-yellow" />
              <span className="text-[11px] font-bold text-white/90 tracking-wide uppercase">
                Clear and fair rental terms
              </span>
            </div>
          </div>

          {/* Card 4: SDG 9 Alignment (8 columns) */}
          <div className="md:col-span-8 bg-brand-sdg9-bg rounded-2xl p-6 md:p-8 relative overflow-hidden group border border-brand-border/40 hover:shadow-md transition-all duration-300">
            <div className="relative z-10 max-w-lg space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 bg-[#f43f5e] rounded-lg flex items-center justify-center text-white font-extrabold text-lg shadow-sm">
                  9
                </div>
                <h3 className="text-[13px] font-extrabold text-brand-dark/95 uppercase tracking-wider">
                  SDG 9 alignment
                </h3>
              </div>
              <h4 className="text-xl md:text-2xl font-bold text-brand-dark tracking-tight">
                Better renting through technology
              </h4>
              <p className="text-sm md:text-base text-brand-dark-text leading-relaxed">
                MySewa supports UN Goal 9 (Industry, Innovation and Infrastructure). We bring renting online, help keep deposits safe and give everyone fair access to housing in Malaysia.
              </p>
            </div>

            {/* Faint industrial wireframe background icon */}
            <div className="absolute right-[-8%] bottom-[-8%] opacity-5 group-hover:scale-105 group-hover:rotate-6 transition-all duration-700 pointer-events-none">
              <Landmark className="w-72 h-72 text-brand-primary" />
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
