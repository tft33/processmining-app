
import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { UploadIcon, FileTextIcon, AlertCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseCSV, getSampleCSV } from "@/utils/processData";
import { EventLogEntry } from "@/types";

interface UploadProps {
  onDataLoaded: (data: EventLogEntry[]) => void;
}

const Upload: React.FC<UploadProps> = ({ onDataLoaded }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [csvContent, setCsvContent] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  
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
        const data = parseCSV(content);
        onDataLoaded(data);
        toast.success("CSV file loaded successfully!");
      } catch (error) {
        if (error instanceof Error) {
          setErrorMessage(error.message);
          toast.error("Error parsing CSV file");
        }
      } finally {
        setIsLoading(false);
      }
    };
    
    reader.onerror = () => {
      setErrorMessage("Error reading file");
      setIsLoading(false);
      toast.error("Error reading file");
    };
    
    reader.readAsText(file);
  }, [onDataLoaded]);
  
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
      const data = parseCSV(sampleData);
      onDataLoaded(data);
      toast.success("Sample data loaded successfully!");
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message);
        toast.error("Error loading sample data");
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleSubmit = () => {
    if (!csvContent) {
      setErrorMessage("Please paste CSV content");
      return;
    }
    
    setIsLoading(true);
    setErrorMessage("");
    
    try {
      const data = parseCSV(csvContent);
      onDataLoaded(data);
      toast.success("CSV content processed successfully!");
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message);
        toast.error("Error parsing CSV content");
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <div className="w-full max-w-3xl mx-auto animate-fade-in">
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Process Mining Visualizer</CardTitle>
          <CardDescription>
            Import your event log CSV file to start analyzing your process data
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
                        The CSV file should contain at least these columns: 
                        <code className="mx-1 px-1 py-0.5 bg-muted rounded">case_id</code>, 
                        <code className="mx-1 px-1 py-0.5 bg-muted rounded">activity</code>, 
                        <code className="mx-1 px-1 py-0.5 bg-muted rounded">timestamp</code>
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
          <Button
            variant="outline"
            size="sm"
            onClick={loadSample}
            disabled={isLoading}
            className="flex items-center gap-1"
          >
            <FileTextIcon className="w-4 h-4" />
            <span>Load Sample Data</span>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

export default Upload;
