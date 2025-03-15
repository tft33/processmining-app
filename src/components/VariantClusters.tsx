
import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EventLogEntry, VariantCluster, ActivityColor } from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  clusterVariants, 
  extractVariants, 
  getActivityColors,
  getCaseVariantMap,
  generateCaseVariantClusterData
} from "@/utils/processData";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { CloudDownloadIcon, InfoIcon } from "lucide-react";
import { toast } from "sonner";

interface VariantClustersProps {
  eventLog: EventLogEntry[];
}

const VariantClusters: React.FC<VariantClustersProps> = ({ eventLog }) => {
  const [clusters, setClusters] = useState<VariantCluster[]>([]);
  const [activityColors, setActivityColors] = useState<ActivityColor[]>([]);
  const [variants, setVariants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [numClusters, setNumClusters] = useState(10);
  const [caseVariantMap, setCaseVariantMap] = useState<Map<string, number>>(new Map());
  
  useEffect(() => {
    setLoading(true);
    
    try {
      // Get consistent colors for activities
      const colors = getActivityColors(eventLog);
      setActivityColors(colors);
      
      // Extract variants
      const extractedVariants = extractVariants(eventLog);
      setVariants(extractedVariants);
      
      // Get case-to-variant mapping
      const caseToVariant = getCaseVariantMap(eventLog, extractedVariants);
      setCaseVariantMap(caseToVariant);
      
      // Cluster variants
      const clustered = clusterVariants(extractedVariants, numClusters);
      setClusters(clustered);
    } catch (error) {
      console.error("Error clustering variants:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog, numClusters]);
  
  const handleNumClustersChange = (value: number[]) => {
    setNumClusters(value[0]);
  };
  
  const downloadClusterCSV = () => {
    if (clusters.length === 0) {
      toast.error("No clusters available to export");
      return;
    }
    
    const csvData = generateCaseVariantClusterData(caseVariantMap, clusters);
    const csvContent = "case_id,variant_id,cluster_id\n" + csvData.join("\n");
    
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "variant_clusters.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success("Cluster CSV downloaded successfully!");
  };
  
  const renderVariantPath = (variantId: number) => {
    const variant = variants.find(v => v.id === variantId);
    if (!variant) return null;
    
    return (
      <div className="flex flex-wrap gap-1 max-w-md">
        {variant.path.map((activity: string, index: number) => {
          const activityInfo = activityColors.find(ac => ac.activity === activity);
          return (
            <Badge
              key={`${variantId}-${index}`}
              className="px-1.5 py-0.5"
              style={{ 
                backgroundColor: activityInfo?.color || "#888",
                color: "white" 
              }}
              title={activity}
            >
              {activityInfo?.abbreviation || activity.substring(0, 3)}
            </Badge>
          );
        })}
      </div>
    );
  };
  
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="loading-spinner mb-4">
          <div></div>
          <div></div>
          <div></div>
          <div></div>
          <div></div>
        </div>
      </div>
    );
  }
  
  return (
    <Card className="shadow-md animate-fade-in">
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>Variant Clusters</CardTitle>
            <CardDescription>Groups of similar process variants based on activity sequences</CardDescription>
          </div>
          <Button 
            variant="secondary" 
            onClick={downloadClusterCSV}
            className="flex items-center gap-2"
          >
            <CloudDownloadIcon className="h-4 w-4" />
            Export Clusters
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-sm font-medium">Number of Clusters: {numClusters}</h3>
          </div>
          <Slider
            defaultValue={[numClusters]}
            max={20}
            min={2}
            step={1}
            onValueChange={handleNumClustersChange}
            className="w-full max-w-md"
          />
        </div>
        
        <div className="mb-6">
          <h3 className="text-sm font-medium mb-2">Activity Legend</h3>
          <div className="flex flex-wrap gap-2">
            {activityColors.map((item) => (
              <div key={item.activity} className="flex items-center gap-1.5">
                <div 
                  className="w-3 h-3 rounded-sm" 
                  style={{ backgroundColor: item.color }} 
                />
                <span className="text-xs">
                  <span className="font-medium">{item.abbreviation}</span> - {item.activity}
                </span>
              </div>
            ))}
          </div>
        </div>
        
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cluster</TableHead>
              <TableHead>Variants</TableHead>
              <TableHead>Cases</TableHead>
              <TableHead>Percentage</TableHead>
              <TableHead>Example Variants</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clusters.map((cluster) => (
              <TableRow key={cluster.id}>
                <TableCell className="font-medium">Cluster {cluster.id}</TableCell>
                <TableCell>{cluster.variants.length}</TableCell>
                <TableCell>{cluster.count} cases</TableCell>
                <TableCell>{cluster.percentage.toFixed(2)}%</TableCell>
                <TableCell>
                  <div className="space-y-2">
                    {cluster.variants
                      .slice(0, 3)
                      .map(variantId => (
                        <div key={variantId} className="flex items-start gap-2">
                          <span className="text-xs text-gray-500 mt-0.5">V{variantId}:</span>
                          {renderVariantPath(variantId)}
                        </div>
                      ))}
                    {cluster.variants.length > 3 && (
                      <div className="text-xs text-muted-foreground">
                        + {cluster.variants.length - 3} more variants
                      </div>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        
        {clusters.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <InfoIcon className="h-12 w-12 mb-2 opacity-20" />
            <p>No clusters found in the event log.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default VariantClusters;
