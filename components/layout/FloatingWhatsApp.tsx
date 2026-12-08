import { WhatsAppIcon } from "@/components/ui/Icons";

export default function FloatingWhatsApp() {
  return (
    <div
      aria-label="Chat with Magna Eco Bites on WhatsApp"
      className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 grid h-16 w-16 place-items-center rounded-full bg-forest text-cream shadow-lift ring-2 ring-honey/70 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:right-6"
    >
      <WhatsAppIcon width={34} height={34} />
    </div>
  );
}
