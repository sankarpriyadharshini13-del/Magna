import { WhatsAppIcon } from "@/components/ui/Icons";
import { site } from "@/data/site";

export default function FloatingWhatsApp() {
  return (
    <a
      href={`https://wa.me/${site.phone.replace(/\D/g, "")}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`Chat with Magna Eco Bites on WhatsApp at ${site.phone}`}
      title="Chat with us on WhatsApp"
      className="focus-ring fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 grid h-16 w-16 place-items-center rounded-full bg-forest text-honey shadow-lift ring-2 ring-honey/70 transition-all hover:-translate-y-1 hover:bg-forest-deep sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:right-6"
    >
      <WhatsAppIcon width={34} height={34} />
    </a>
  );
}
