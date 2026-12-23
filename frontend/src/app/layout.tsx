import type { Metadata } from "next";
import "./globals.css";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer } from "react-toastify";
import { Shell } from "@/components/layout/shell";
import { TranslationProvider, AuthProvider } from "@/context";

export const metadata: Metadata = {
  title: "Tile Catalogue — Product workspace",
  description: "A production-grade tile product management foundation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <TranslationProvider defaultLocale="en">
          <AuthProvider>
            <Shell>{children}</Shell>
            <ToastContainer
              position="bottom-right"
              autoClose={4000}
              newestOnTop
              closeOnClick
              pauseOnHover
              theme="dark"
            />
          </AuthProvider>
        </TranslationProvider>
      </body>
    </html>
  );
}
