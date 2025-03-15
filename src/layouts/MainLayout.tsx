
import React from "react";
import Navbar from "@/components/Navbar";
import { cn } from "@/lib/utils";

interface MainLayoutProps {
  children: React.ReactNode;
  className?: string;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children, className }) => {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Navbar />
      <main className={cn("flex-1 px-4 sm:px-6 lg:px-8 py-6 transition-all duration-300 ease-in-out", className)}>
        {children}
      </main>
      <footer className="border-t py-4 px-4 text-center text-sm text-muted-foreground">
        <p>Process Mining Visualizer • {new Date().getFullYear()}</p>
      </footer>
    </div>
  );
};

export default MainLayout;
