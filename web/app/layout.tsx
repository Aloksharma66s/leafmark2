import "./global.css";
import "./premium.css";
import "./edition.css";
export const metadata = { title: "Leafmark — Independent digital library" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
