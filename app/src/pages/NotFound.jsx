import { Link, useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAuth } from "@/lib/auth";

export const NotFound = () => {
  const nav = useNavigate();
  const { user } = useAuth();

  const dashboardPath = user
    ? user.role?.toUpperCase() === "PROFESSIONAL"
      ? "/dashboard/professional"
      : "/dashboard/developer"
    : null;

  return (
    <main className="flex min-h-screen flex-col bg-bg text-ink">
      <header className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/"><Logo size="lg" /></Link>
        <ThemeToggle />
      </header>

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <p className="font-mono text-[120px] font-bold leading-none text-brand-lime opacity-80 select-none lg:text-[200px]">
          404
        </p>
        <h1 className="display-xl mt-4 text-[36px] leading-[1.05] lg:text-[56px]">
          This page doesn't exist.
        </h1>
        <p className="mt-5 max-w-[480px] text-[16px] leading-[1.6] text-ink-2">
          The URL you visited is either wrong or this page was moved. Let's get you
          back to practicing.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={() => nav(-1)}>
            ← Go back
          </Button>
          <Link to="/">
            <Button variant="outline" size="lg">Home</Button>
          </Link>
          {dashboardPath && (
            <Link to={dashboardPath}>
              <Button variant="outline" size="lg">Dashboard</Button>
            </Link>
          )}
        </div>

        <div className="mt-16 grid grid-cols-1 gap-3 sm:grid-cols-3 max-w-[640px] text-left">
          {[
            { label: "Start an AI interview", to: "/interview/ai", desc: "Jump into a session now" },
            { label: "Browse professionals", to: "/professionals", desc: "Book a mock with a senior" },
            { label: "Community", to: "/community", desc: "Read real interview stories" },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group rounded-2xl border border-line bg-bg-elevated p-4 transition-all hover:border-line-strong hover:-translate-y-0.5"
            >
              <p className="text-[14px] font-medium text-ink group-hover:text-brand-emerald transition-colors">
                {item.label}
              </p>
              <p className="mt-1 text-[12.5px] text-ink-3">{item.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
};
