
import React from "react";
import { Button } from "@/components/ui/button";
import { DownloadIcon, UploadIcon, FileIcon, BarChart3, ListFilter, HelpCircle, GitBranchIcon } from "lucide-react";
import { ViewMode } from "@/types";

interface NavbarProps {
  viewMode?: ViewMode;
  setViewMode?: (mode: ViewMode) => void;
  hasData?: boolean;
  onDownloadCSV?: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ 
  viewMode, 
  setViewMode, 
  hasData = false,
  onDownloadCSV
}) => {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-10 h-10 rounded-md bg-primary text-primary-foreground font-bold text-lg">
            PM
          </div>
          <span className="font-semibold text-lg">Process Mining Visualizer</span>
        </div>

        {hasData && setViewMode && (
          <nav className="mx-auto flex items-center gap-1">
            <Button 
              variant={viewMode === "process-map" ? "default" : "ghost"} 
              size="sm"
              onClick={() => setViewMode("process-map")}
              className="flex items-center gap-1"
            >
              <FileIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Process Map</span>
            </Button>
            
            <Button 
              variant={viewMode === "metrics" ? "default" : "ghost"} 
              size="sm"
              onClick={() => setViewMode("metrics")}
              className="flex items-center gap-1"
            >
              <BarChart3 className="w-4 h-4" />
              <span className="hidden sm:inline">Metrics</span>
            </Button>
            
            <Button 
              variant={viewMode === "event-log" ? "default" : "ghost"} 
              size="sm"
              onClick={() => setViewMode("event-log")}
              className="flex items-center gap-1"
            >
              <ListFilter className="w-4 h-4" />
              <span className="hidden sm:inline">Event Log</span>
            </Button>
            
            <Button 
              variant={viewMode === "variants" ? "default" : "ghost"} 
              size="sm"
              onClick={() => setViewMode("variants")}
              className="flex items-center gap-1"
            >
              <FileIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Variants</span>
            </Button>
            
            <Button 
              variant={viewMode === "variant-clusters" ? "default" : "ghost"} 
              size="sm"
              onClick={() => setViewMode("variant-clusters")}
              className="flex items-center gap-1"
            >
              <GitBranchIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Clusters</span>
            </Button>
          </nav>
        )}

        <div className="flex items-center gap-2">
          {hasData && onDownloadCSV && (
            <Button 
              variant="outline" 
              size="sm"
              onClick={onDownloadCSV}
              className="flex items-center gap-1"
            >
              <DownloadIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Export</span>
            </Button>
          )}
          
          <Button 
            variant="outline" 
            size="icon"
            asChild
          >
            <a href="https://github.com/your-username/process-mining-visualizer" target="_blank" rel="noopener noreferrer">
              <HelpCircle className="w-4 h-4" />
              <span className="sr-only">Help</span>
            </a>
          </Button>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
