
import React, { useState } from "react";
import MainLayout from "@/layouts/MainLayout";
import Upload from "@/components/Upload";
import ProcessMap from "@/components/ProcessMap";
import Metrics from "@/components/Metrics";
import EventLog from "@/components/EventLog";
import { EventLogEntry, ViewMode } from "@/types";
import Navbar from "@/components/Navbar";
import { toast } from "sonner";

const Index = () => {
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>("process-map");
  
  const handleDataLoaded = (data: EventLogEntry[]) => {
    setEventLog(data);
  };
  
  const handleDownloadCSV = () => {
    if (eventLog.length === 0) return;
    
    // Get all columns
    const columns = new Set<string>();
    eventLog.forEach(entry => {
      Object.keys(entry).forEach(key => columns.add(key));
    });
    
    const headerRow = Array.from(columns).join(",");
    const dataRows = eventLog.map(entry => {
      return Array.from(columns)
        .map(col => {
          const value = entry[col] || "";
          // Escape commas and quotes
          return typeof value === "string" && (value.includes(",") || value.includes('"'))
            ? `"${value.replace(/"/g, '""')}"`
            : value;
        })
        .join(",");
    });
    
    const csvContent = [headerRow, ...dataRows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "event_log.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("CSV file downloaded successfully!");
  };
  
  return (
    <MainLayout>
      {eventLog.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[80vh]">
          <Upload onDataLoaded={handleDataLoaded} />
        </div>
      ) : (
        <div className="space-y-6">
          <Navbar 
            viewMode={viewMode} 
            setViewMode={setViewMode} 
            hasData={true}
            onDownloadCSV={handleDownloadCSV}
          />
          
          {viewMode === "process-map" && <ProcessMap eventLog={eventLog} />}
          {viewMode === "metrics" && <Metrics eventLog={eventLog} />}
          {viewMode === "event-log" && <EventLog eventLog={eventLog} />}
          {viewMode === "variants" && (
            <div className="flex items-center justify-center h-[calc(100vh-15rem)]">
              <div className="text-center">
                <h2 className="text-2xl font-bold mb-2">Variants View</h2>
                <p className="text-muted-foreground">Coming soon in a future update.</p>
              </div>
            </div>
          )}
        </div>
      )}
    </MainLayout>
  );
};

export default Index;
