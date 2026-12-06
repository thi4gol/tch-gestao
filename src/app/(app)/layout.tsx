import { Acesso } from "@/components/acesso";
import { AppShell } from "@/components/shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Acesso><AppShell>{children}</AppShell></Acesso>;
}
