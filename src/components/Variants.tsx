
import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { extractVariants } from "@/utils/processData";
import { EventLogEntry, Variant } from "@/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InfoIcon, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";

interface VariantsProps {
  eventLog: EventLogEntry[];
}

const VARIANT_COLORS = [
  "#3b82f6", // blue
  "#22c55e", // green
  "#ef4444", // red
  "#f59e0b", // amber
  "#8b5cf6", // purple
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#14b8a6", // teal
  "#f97316", // orange
  "#a855f7", // violet
];

const Variants: React.FC<VariantsProps> = ({ eventLog }) => {
  const [variants, setVariants] = useState<Variant[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<'id' | 'count' | 'percentage'>('count');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  
  useEffect(() => {
    setLoading(true);
    
    try {
      let allVariants = extractVariants(eventLog);
      
      // Assign colors to variants
      allVariants = allVariants.map((variant, index) => ({
        ...variant,
        color: VARIANT_COLORS[index % VARIANT_COLORS.length]
      }));
      
      setVariants(allVariants);
    } catch (error) {
      console.error("Error extracting variants:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog]);
  
  const toggleSort = (field: 'id' | 'count' | 'percentage') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };
  
  const sortedVariants = [...variants].sort((a, b) => {
    let comparison = 0;
    
    if (sortField === 'id') {
      comparison = a.id - b.id;
    } else if (sortField === 'count') {
      comparison = a.count - b.count;
    } else if (sortField === 'percentage') {
      comparison = a.percentage - b.percentage;
    }
    
    return sortDirection === 'asc' ? comparison : -comparison;
  });
  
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
        <CardTitle>Process Variants</CardTitle>
        <CardDescription>Different paths cases take through the process</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('id')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Variant
                  {sortField === 'id' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>Activities</TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('count')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Cases
                  {sortField === 'count' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>
                <Button 
                  variant="ghost" 
                  onClick={() => toggleSort('percentage')}
                  className="font-medium flex items-center gap-1 px-2"
                >
                  Percentage
                  {sortField === 'percentage' && (
                    <ArrowUpDown className="h-3 w-3" />
                  )}
                </Button>
              </TableHead>
              <TableHead>Path</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedVariants.map((variant) => (
              <TableRow key={variant.id}>
                <TableCell className="font-medium">Variant {variant.id}</TableCell>
                <TableCell>{variant.path.length} events</TableCell>
                <TableCell>{variant.count} cases</TableCell>
                <TableCell>{variant.percentage.toFixed(2)}%</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {variant.path.map((activity, index) => (
                      <div
                        key={`${variant.id}-${index}`}
                        className="flex items-center justify-center rounded p-1 text-white text-xs"
                        style={{ backgroundColor: variant.color }}
                        title={activity}
                      >
                        {activity.substring(0, 4)}
                      </div>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        
        {variants.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <InfoIcon className="h-12 w-12 mb-2 opacity-20" />
            <p>No variants found in the event log.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default Variants;
