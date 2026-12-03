import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Growa CityView | Earthna",
  description:
    "Qatar urban green intelligence workspace for Earthna — inventory, thermal analysis and research products.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
