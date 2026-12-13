import { WhatsAppIcon } from "@/components/ui/Icons";
import { site } from "@/data/site";

export default function FloatingWhatsApp() {
  return (
    <a
      href={`https://wa.me/91${site.phone}?text=${encodeURIComponent("Hello Magna Eco Bites")}`}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with Magna Eco Bites on WhatsApp"
      className="focus-ring fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 grid h-16 w-16 place-items-center rounded-full bg-forest text-cream shadow-lift ring-2 ring-honey/70 transition-all duration-200 hover:-translate-y-1 hover:scale-105 hover:bg-forest-deep hover:shadow-[0_14px_35px_rgba(0,0,0,.28)] active:translate-y-0 active:scale-95 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:right-6"
    >
      <WhatsAppIcon width={34} height={34} />
    </a>
  );
}
