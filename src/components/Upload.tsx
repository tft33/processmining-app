import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { UploadIcon, FileTextIcon, AlertCircleIcon, ExternalLinkIcon } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseCSV, getSampleCSV } from "@/utils/processData";
import { EventLogEntry, ColumnMapping } from "@/types";
import ColumnMappingComponent from "./ColumnMapping";

interface UploadProps {
  onDataLoaded: (data: EventLogEntry[]) => void;
}

const Upload: React.FC<UploadProps> = ({ onDataLoaded }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [csvContent, setCsvContent] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [showMapping, setShowMapping] = useState(false);
  const [csvColumns, setCsvColumns] = useState<string[]>([]);
  
  const processCSVWithMapping = (mappings: ColumnMapping[], csvData: string) => {
    try {
      const data = parseCSV(csvData, mappings);
      onDataLoaded(data);
      toast.success("CSV file processed successfully!");
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message);
        toast.error("Error processing CSV file");
      }
    } finally {
      setIsLoading(false);
      setShowMapping(false);
    }
  };
  
  const extractHeadersFromCSV = (csv: string): string[] => {
    const firstLine = csv.split('\n')[0];
    return firstLine.split(',').map(header => header.trim());
  };
  
  const onDrop = useCallback((acceptedFiles: File[]) => {
    setErrorMessage("");
    
    if (acceptedFiles.length === 0) {
      return;
    }
    
    const file = acceptedFiles[0];
    
    if (file.type !== "text/csv" && !file.name.endsWith(".csv")) {
      setErrorMessage("Please upload a CSV file");
      return;
    }
    
    setIsLoading(true);
    
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setCsvContent(content);
      
      try {
        const headers = extractHeadersFromCSV(content);
        setCsvColumns(headers);
        setShowMapping(true);
      } catch (error) {
        if (error instanceof Error) {
          setErrorMessage(error.message);
          toast.error("Error parsing CSV file");
        }
        setIsLoading(false);
      }
    };
    
    reader.onerror = () => {
      setErrorMessage("Error reading file");
      setIsLoading(false);
      toast.error("Error reading file");
    };
    
    reader.readAsText(file);
  }, []);
  
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop,
    accept: {
      "text/csv": [".csv"]
    },
    maxFiles: 1
  });
  
  const loadSample = () => {
    setIsLoading(true);
    setErrorMessage("");
    
    try {
      const sampleData = getSampleCSV();
      setCsvContent(sampleData);
      const headers = extractHeadersFromCSV(sampleData);
      setCsvColumns(headers);
      setShowMapping(true);
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message);
        toast.error("Error loading sample data");
      }
      setIsLoading(false);
    }
  };
  
  const handleSubmit = () => {
    if (!csvContent) {
      setErrorMessage("Please paste CSV content");
      return;
    }
    
    try {
      const headers = extractHeadersFromCSV(csvContent);
      setCsvColumns(headers);
      setShowMapping(true);
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message);
        toast.error("Error parsing CSV content");
      }
    }
  };
  
  if (showMapping) {
    return (
      <ColumnMappingComponent 
        columns={csvColumns} 
        onMappingComplete={processCSVWithMapping} 
        rawData={csvContent}
        onCancel={() => {
          setShowMapping(false);
          setIsLoading(false);
        }}
      />
    );
  }
  
  return (
    <div className="w-full max-w-3xl mx-auto animate-fade-in">
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Import Event Log</CardTitle>
          <CardDescription>
            Upload your process data to begin analysis and visualization
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="upload" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="upload">Upload CSV</TabsTrigger>
              <TabsTrigger value="paste">Paste CSV</TabsTrigger>
            </TabsList>
            
            <TabsContent value="upload" className="pt-4">
              <div 
                {...getRootProps()} 
                className={`
                  border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all 
                  ${isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-secondary/50'}
                  ${errorMessage ? 'border-destructive/50 bg-destructive/5' : ''}
                `}
              >
                <input {...getInputProps()} />
                <div className="flex flex-col items-center justify-center space-y-4">
                  <div className="p-3 rounded-full bg-primary/10">
                    <UploadIcon className="w-8 h-8 text-primary" />
                  </div>
                  
                  {isLoading ? (
                    <div className="loading-spinner">
                      <div></div>
                      <div></div>
                      <div></div>
                      <div></div>
                      <div></div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <p className="text-lg font-medium">
                          {isDragActive ? "Drop the CSV file here" : "Drag and drop your CSV file here"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          or click to browse files
                        </p>
                      </div>
                      
                      {errorMessage && (
                        <div className="flex items-center gap-2 text-destructive">
                          <AlertCircleIcon className="w-4 h-4" />
                          <span>{errorMessage}</span>
                        </div>
                      )}
                      
                      <div className="text-xs text-muted-foreground">
                        You'll have the opportunity to map your CSV columns to the required fields after upload
                      </div>
                    </>
                  )}
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="paste" className="pt-4">
              <div className="space-y-4">
                <div className="grid w-full gap-2">
                  <textarea
                    className="flex min-h-[200px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    placeholder="Paste your CSV content here..."
                    value={csvContent}
                    onChange={(e) => setCsvContent(e.target.value)}
                    disabled={isLoading}
                  />
                  {errorMessage && (
                    <div className="flex items-center gap-2 text-destructive text-sm">
                      <AlertCircleIcon className="w-4 h-4" />
                      <span>{errorMessage}</span>
                    </div>
                  )}
                </div>
                
                <Button 
                  className="w-full" 
                  disabled={isLoading || !csvContent} 
                  onClick={handleSubmit}
                >
                  {isLoading ? (
                    <div className="loading-spinner">
                      <div></div>
                      <div></div>
                      <div></div>
                      <div></div>
                      <div></div>
                    </div>
                  ) : (
                    <span>Process CSV Data</span>
                  )}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
        
        <CardFooter className="flex justify-between items-center border-t px-6 py-4">
          <div className="text-sm text-muted-foreground">
            Don't have a CSV file?
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadSample}
              disabled={isLoading}
              className="flex items-center gap-1"
            >
              <FileTextIcon className="w-4 h-4" />
              <span>Use Sample Data</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex items-center gap-1"
              asChild
            >
              <a 
                href="https://eventlog.anttonikola.fi/" 
                target="_blank" 
                rel="noopener noreferrer"
              >
                <FileTextIcon className="w-4 h-4" />
                <span>Generate Event Log</span>
                <ExternalLinkIcon className="w-3 h-3 ml-1" />
              </a>
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

export default Upload;
