
import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SearchIcon, RefreshCwIcon, FilterIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { EventLogEntry } from "@/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface EventLogProps {
  eventLog: EventLogEntry[];
}

const EventLog: React.FC<EventLogProps> = ({ eventLog }) => {
  const [filteredLog, setFilteredLog] = useState<EventLogEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [allColumns, setAllColumns] = useState<string[]>([]);
  
  // Extract all possible columns from event log
  useEffect(() => {
    if (eventLog.length > 0) {
      const columns = new Set<string>();
      eventLog.forEach(entry => {
        Object.keys(entry).forEach(key => columns.add(key));
      });
      const columnArray = Array.from(columns);
      setAllColumns(columnArray);
      
      // Default columns to display
      const defaultColumns = ["caseId", "activity", "timestamp"];
      const additionalColumns = ["resource", "cost"].filter(col => columnArray.includes(col));
      setSelectedColumns([...defaultColumns, ...additionalColumns]);
    }
  }, [eventLog]);
  
  // Filter and paginate event log
  useEffect(() => {
    let filtered = [...eventLog];
    
    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(entry => {
        return Object.values(entry).some(value => 
          typeof value === "string" && value.toLowerCase().includes(query)
        );
      });
    }
    
    setFilteredLog(filtered);
    setCurrentPage(1);
  }, [eventLog, searchQuery]);
  
  const totalPages = Math.ceil(filteredLog.length / pageSize);
  const paginatedLog = filteredLog.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  
  const nextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(prev => prev + 1);
    }
  };
  
  const prevPage = () => {
    if (currentPage > 1) {
      setCurrentPage(prev => prev - 1);
    }
  };
  
  const resetFilters = () => {
    setSearchQuery("");
  };
  
  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleString();
    } catch {
      return dateString;
    }
  };
  
  const toggleColumn = (column: string) => {
    setSelectedColumns(prev => {
      if (prev.includes(column)) {
        return prev.filter(col => col !== column);
      } else {
        return [...prev, column];
      }
    });
  };
  
  return (
    <Card className="flex-1 shadow-md animate-fade-in">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between space-y-2 sm:space-y-0">
          <div>
            <CardTitle>Event Log</CardTitle>
            <CardDescription>
              Browse and search through the raw event data
            </CardDescription>
          </div>
          <div className="flex items-center space-x-2">
            <div className="relative">
              <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search events..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-9 w-full md:w-64"
              />
            </div>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-9">
                  <FilterIcon className="h-4 w-4 mr-2" />
                  Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {allColumns.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column}
                    checked={selectedColumns.includes(column)}
                    onCheckedChange={() => toggleColumn(column)}
                  >
                    {column}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            
            <Button variant="outline" size="sm" onClick={resetFilters} className="h-9">
              <RefreshCwIcon className="h-4 w-4" />
              <span className="sr-only">Reset filters</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-auto h-[calc(100vh-13rem)]">
          <Table>
            <TableHeader className="sticky top-0 bg-background z-10">
              <TableRow>
                {selectedColumns.map((column) => (
                  <TableHead key={column} className="whitespace-nowrap">
                    {column}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedLog.length > 0 ? (
                paginatedLog.map((entry, index) => (
                  <TableRow key={`${entry.caseId}-${index}`}>
                    {selectedColumns.map((column) => (
                      <TableCell key={column} className="whitespace-nowrap">
                        {column === "timestamp" && entry[column]
                          ? formatDate(entry[column] as string)
                          : entry[column] !== undefined
                          ? String(entry[column])
                          : ""}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={selectedColumns.length} className="text-center py-8 text-muted-foreground">
                    {searchQuery ? "No events found matching your search" : "No events in the log"}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        
        {filteredLog.length > 0 && (
          <div className="flex items-center justify-between px-4 py-4 border-t">
            <div className="text-sm text-muted-foreground">
              Showing {(currentPage - 1) * pageSize + 1}-
              {Math.min(currentPage * pageSize, filteredLog.length)} of {filteredLog.length} events
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={prevPage}
                disabled={currentPage === 1}
                className="h-8 w-8 p-0"
              >
                <ChevronLeftIcon className="h-4 w-4" />
                <span className="sr-only">Previous page</span>
              </Button>
              <span className="text-sm">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={nextPage}
                disabled={currentPage >= totalPages}
                className="h-8 w-8 p-0"
              >
                <ChevronRightIcon className="h-4 w-4" />
                <span className="sr-only">Next page</span>
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default EventLog;
