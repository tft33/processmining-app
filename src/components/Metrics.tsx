
import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { Metrics as MetricsType } from "@/types";
import { calculateMetrics, formatDuration } from "@/utils/processData";
import { EventLogEntry } from "@/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertCircleIcon, ClockIcon, FileTextIcon, UserIcon, ChevronRightIcon, ActivityIcon, CheckCircleIcon, RepeatIcon } from "lucide-react";

interface MetricsProps {
  eventLog: EventLogEntry[];
}

const COLORS = ["#3b82f6", "#22c55e", "#ef4444", "#f59e0b", "#8b5cf6", "#ec4899"];

const Metrics: React.FC<MetricsProps> = ({ eventLog }) => {
  const [metrics, setMetrics] = useState<MetricsType | null>(null);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    setLoading(true);
    
    try {
      const calculatedMetrics = calculateMetrics(eventLog);
      setMetrics(calculatedMetrics);
    } catch (error) {
      console.error("Error calculating metrics:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog]);
  
  if (loading || !metrics) {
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
  
  // Prepare chart data
  const activitiesData = Object.entries(metrics.activitiesCount)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  const resourcesData = Object.entries(metrics.resourcesUtilization)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  
  const startActivitiesData = Object.entries(metrics.startActivities)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  
  const endActivitiesData = Object.entries(metrics.endActivities)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
    
  const reworkActivitiesData = Object.entries(metrics.reworkActivities)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 animate-fade-in">
      {/* Main KPIs */}
      <div className="md:col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center space-x-4">
              <div className="p-2 rounded-full bg-blue-100">
                <FileTextIcon className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Cases</p>
                <h3 className="text-2xl font-bold">{metrics.totalCases.toLocaleString()}</h3>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center space-x-4">
              <div className="p-2 rounded-full bg-green-100">
                <ActivityIcon className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Events</p>
                <h3 className="text-2xl font-bold">{metrics.totalEvents.toLocaleString()}</h3>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center space-x-4">
              <div className="p-2 rounded-full bg-purple-100">
                <ClockIcon className="h-6 w-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Avg. Case Duration</p>
                <h3 className="text-2xl font-bold">{formatDuration(metrics.avgCaseDuration)}</h3>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center space-x-4">
              <div className="p-2 rounded-full bg-amber-100">
                <AlertCircleIcon className="h-6 w-6 text-amber-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Variants</p>
                <h3 className="text-2xl font-bold">{metrics.variantsCount.toLocaleString()}</h3>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center space-x-4">
              <div className="p-2 rounded-full bg-red-100">
                <RepeatIcon className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Rework Percentage</p>
                <h3 className="text-2xl font-bold">{metrics.reworkPercentage.toFixed(1)}%</h3>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Activities chart */}
      <Card className="md:col-span-8 shadow-md">
        <CardHeader>
          <CardTitle>Top Activities</CardTitle>
          <CardDescription>Most frequent activities in the process</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activitiesData}
                margin={{
                  top: 10,
                  right: 10,
                  left: 10,
                  bottom: 50,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis 
                  dataKey="name" 
                  angle={-45} 
                  textAnchor="end" 
                  tick={{ fontSize: 12 }}
                  height={70}
                />
                <YAxis />
                <Tooltip 
                  formatter={(value) => [`${value} events`, "Count"]}
                  labelFormatter={(label) => `Activity: ${label}`}
                />
                <Bar 
                  dataKey="count" 
                  fill="#3b82f6" 
                  radius={[4, 4, 0, 0]}
                  className="chart-line"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
      
      {/* Resources chart */}
      <Card className="md:col-span-4 shadow-md">
        <CardHeader>
          <CardTitle>Resources Utilization</CardTitle>
          <CardDescription>Distribution of events by resource</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center">
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={resourcesData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  outerRadius={80}
                  dataKey="count"
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {resourcesData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${value} events`, "Count"]} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
      
      {/* Start/End/Rework activities */}
      <Card className="md:col-span-12 shadow-md">
        <CardHeader>
          <CardTitle>Process Analysis</CardTitle>
          <CardDescription>Distribution of process start, end and rework activities</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="start">
            <TabsList>
              <TabsTrigger value="start" className="flex items-center gap-1">
                <ChevronRightIcon className="h-4 w-4" />
                <span>Start Activities</span>
              </TabsTrigger>
              <TabsTrigger value="end" className="flex items-center gap-1">
                <CheckCircleIcon className="h-4 w-4" />
                <span>End Activities</span>
              </TabsTrigger>
              <TabsTrigger value="rework" className="flex items-center gap-1">
                <RepeatIcon className="h-4 w-4" />
                <span>Rework Activities</span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="start">
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={startActivitiesData}
                    margin={{
                      top: 20,
                      right: 30,
                      left: 20,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>
            <TabsContent value="end">
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={endActivitiesData}
                    margin={{
                      top: 20,
                      right: 30,
                      left: 20,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>
            <TabsContent value="rework">
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reworkActivitiesData}
                    margin={{
                      top: 20,
                      right: 30,
                      left: 20,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip formatter={(value) => [`${value} repetitions`, "Count"]} />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default Metrics;
