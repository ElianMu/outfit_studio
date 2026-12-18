import { StoreProvider } from "@/lib/client/store";
import { BottomNav } from "@/components/ui";
import { BackgroundRemover } from "@/components/bgremove";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider>
      <div className="safe-b max-w-xl mx-auto min-h-dvh">{children}</div>
      <BottomNav />
      <BackgroundRemover />
    </StoreProvider>
  );
}
