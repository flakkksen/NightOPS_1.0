import React, { useMemo, useState, useEffect } from 'react';
import { AppData, VenueZone, Artist, Staff } from '../types';
import { StealthPanel, Input, Button, Badge } from './Shared';
import { Layers, Truck, Users, Music, Briefcase, Plus, AlertCircle, Calendar, Clock, Target, CalendarDays, Settings, Share2, Link as LinkIcon, RefreshCcw, Lock, Unlock, Edit2, FileText, Download } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

interface MissionProps {
  data: AppData;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
  onAssignSlot: (slotId: string, type: 'ARTIST' | 'STAFF') => void;
  onPortalClick: (artistId: number) => void;
  getPortalLink: (artistId: number) => Promise<string>;
}

export const Mission: React.FC<MissionProps> = ({ data, setData, onAssignSlot, onPortalClick, getPortalLink }) => {
  const [selectedDate, setSelectedDate] = useState<string>(data.eventConfig.activeDates?.[0] || data.eventConfig.date);
  const [editingDurationZoneId, setEditingDurationZoneId] = useState<number | null>(null);

  // Sync selected date if data changes significantly
  useEffect(() => {
     if (data.eventConfig.activeDates && !data.eventConfig.activeDates.includes(selectedDate)) {
         setSelectedDate(data.eventConfig.activeDates[0]);
     }
  }, [data.eventConfig.activeDates]);

  // -- HELPERS --
  const calculateDurationHours = (start: string, end: string) => {
      if (!start || !end) return 0;
      const [sH, sM] = start.split(':').map(Number);
      const [eH, eM] = end.split(':').map(Number);
      let s = sH + sM / 60;
      let e = eH + eM / 60;
      if (e < s) e += 24; // Handle midnight crossing
      return e - s;
  };

  const getEffectiveSlotCount = (zone: VenueZone, date: string) => {
      const schedule = zone.schedule?.[date];
      if (schedule?.customSlotCount !== undefined) {
          return schedule.customSlotCount;
      }
      
      const start = schedule?.start || zone.start;
      const end = schedule?.end || zone.end;
      const totalHours = calculateDurationHours(start, end);
      
      if (totalHours <= 0) return 0;

      if (zone.type === 'FLOOR') {
          const slotDurationMins = data.venueDefaults.slotDuration || 60;
          return Math.max(1, Math.ceil((totalHours * 60) / slotDurationMins));
      } else {
          const shiftLengthHours = data.venueDefaults.shiftLength || 8;
          return Math.max(1, Math.ceil(totalHours / shiftLengthHours));
      }
  };

  const getSlotTimes = (startStr: string, endStr: string, totalSlots: number, index: number) => {
        if (!startStr || !endStr) return "00:00 - 00:00";
        
        const [sH, sM] = startStr.split(':').map(Number);
        const [eH, eM] = endStr.split(':').map(Number);
        let start = sH * 60 + sM;
        let end = eH * 60 + eM;
        if (end < start) end += 24 * 60; // Handle midnight crossing

        const totalDuration = end - start;
        const slotDuration = totalDuration / totalSlots;

        const myStartMins = start + (slotDuration * index); // 0-based index logic
        const myEndMins = start + (slotDuration * (index + 1)); // -1 based on array, but logic needs 0

        const format = (m: number) => {
            let h = Math.floor(m / 60) % 24;
            let min = Math.floor(m % 60);
            return `${h.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
        };
        return `${format(myStartMins)} - ${format(myEndMins)}`;
  };

  // -- HANDLERS --
  const updateConfig = (field: string, val: any) => {
      setData(prev => ({
          ...prev,
          eventConfig: { ...prev.eventConfig, [field]: val }
      }));
  };

  const updateDaySchedule = (zoneId: number, field: 'start' | 'end' | 'active' | 'customSlotCount', val: any) => {
      setData(prev => ({
          ...prev,
          zones: prev.zones.map(z => {
              if (z.id !== zoneId) return z;
              // Ensure schedule object exists
              const currentSchedule = z.schedule || {};
              const daySchedule = currentSchedule[selectedDate] || { start: z.start, end: z.end, active: z.active };
              
              return {
                  ...z,
                  schedule: {
                      ...currentSchedule,
                      [selectedDate]: { ...daySchedule, [field]: val }
                  }
              };
          })
      }));
  };

  // Recalculates slot count based on a new target duration (IN MINUTES)
  const handleDurationChange = (zoneId: number, newDurationMins: number) => {
      if (newDurationMins <= 0) return;
      
      const zone = data.zones.find(z => z.id === zoneId);
      if (!zone) return;

      const schedule = zone.schedule?.[selectedDate] || { start: zone.start, end: zone.end };
      const totalHours = calculateDurationHours(schedule.start, schedule.end);
      
      // Calculate new count
      const newCount = Math.ceil((totalHours * 60) / newDurationMins);
      
      updateDaySchedule(zoneId, 'customSlotCount', newCount);
  };

  const updateArtistGL = (artistId: number, newAllowance: number) => {
      setData(prev => ({
          ...prev,
          artists: prev.artists.map(a => a.id === artistId ? { ...a, glAllowance: newAllowance } : a)
      }));
  };

  const copyPortalLink = async (artistId: number, artistName: string) => {
      let link: string;
      try {
          // Random, unguessable token per artist and event (created on first use).
          link = await getPortalLink(artistId);
      } catch (err) {
          console.error('Failed to create portal link', err);
          alert('COULD NOT CREATE PORTAL LINK. CHECK CONNECTION AND TRY AGAIN.');
          return;
      }

      if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(link).then(() => {
              alert(`LINK COPIED FOR: ${artistName}\n${link}`);
          }).catch(() => {
              prompt(`COPY LINK MANUALLY FOR: ${artistName}`, link);
          });
      } else {
          // Fallback for non-HTTPS or unsupported browsers
          prompt(`COPY LINK MANUALLY FOR: ${artistName}`, link);
      }
  };

  // -- EXPORT PDF FUNCTION --
  const handleExportPDF = () => {
    // Start in Landscape for the Gantt Overview
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const dates = data.eventConfig.activeDates || [data.eventConfig.date];
    const eventName = data.eventConfig.name;

    // Helper to convert time string (HH:MM) to minutes from a base time (e.g., event start)
    const getMinutesFromBase = (timeStr: string, baseTimeStr: string) => {
        const [tH, tM] = timeStr.split(':').map(Number);
        const [bH, bM] = baseTimeStr.split(':').map(Number);
        
        let tMins = tH * 60 + tM;
        const bMins = bH * 60 + bM;
        
        if (tMins < bMins && bH > 12 && tH < 12) {
            tMins += 24 * 60;
        }
        return tMins - bMins;
    };

    // --- LOOP THROUGH EACH DATE ---
    dates.forEach((date, dateIndex) => {
        const dateStr = new Date(date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        
        // SORT ACTIVE ZONES ALPHABETICALLY
        // This ensures similar names (Main Bar, Main Floor) appear together
        const activeZones = data.zones
            .filter(z => z.schedule?.[date]?.active)
            .sort((a, b) => a.name.localeCompare(b.name));

        // -------------------------
        // 1. MASTER GANTT OVERVIEW (Landscape)
        // -------------------------
        if (dateIndex > 0) doc.addPage('a4', 'landscape');

        doc.setFillColor(15, 23, 42); // Slate 900
        doc.rect(0, 0, 297, 20, 'F'); // Header Bar
        doc.setFontSize(16);
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.text(`MASTER OVERVIEW: ${dateStr.toUpperCase()}`, 10, 13);
        doc.setFontSize(10);
        doc.text(eventName, 280, 13, { align: 'right' });

        if (activeZones.length === 0) {
            doc.setTextColor(0);
            doc.text("No active zones for this date.", 10, 40);
        } else {
            const timelineStart = "20:00"; 
            const timelineHours = 14; 
            const pxPerMin = 260 / (timelineHours * 60);
            const startX = 25;
            const startY = 40;
            const rowHeight = 15;

            // Draw Time Axis
            doc.setTextColor(100);
            doc.setFontSize(8);
            doc.setDrawColor(200);
            for (let h = 0; h <= timelineHours; h++) {
                const hourX = startX + (h * 60 * pxPerMin);
                const currentHour = (20 + h) % 24;
                const timeLabel = `${currentHour.toString().padStart(2, '0')}:00`;
                
                doc.text(timeLabel, hourX, 35, { align: 'center' });
                doc.line(hourX, 36, hourX, 38);
                doc.setDrawColor(240);
                doc.line(hourX, 40, hourX, 190);
            }

            // Draw Zones (Sorted)
            activeZones.forEach((zone, zIdx) => {
                const y = startY + (zIdx * rowHeight);
                const schedule = zone.schedule?.[date];
                if (!schedule) return;

                doc.setFontSize(9);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(0);
                doc.text(zone.name, 10, y + 8);
                
                doc.setFillColor(245, 245, 245);
                doc.rect(startX, y, 260, 10, 'F');

                const slotCount = getEffectiveSlotCount(zone, date);
                for (let i = 0; i < slotCount; i++) {
                    const timeRange = getSlotTimes(schedule.start, schedule.end, slotCount, i);
                    const [sStr, eStr] = timeRange.split(' - ');
                    
                    const slotStartMin = getMinutesFromBase(sStr, timelineStart);
                    const slotEndMin = getMinutesFromBase(eStr, timelineStart);
                    
                    const barX = startX + (slotStartMin * pxPerMin);
                    const barW = (slotEndMin - slotStartMin) * pxPerMin;

                    const displayIndex = i + 1;
                    const slotId = zone.type === 'FLOOR' 
                        ? `ART-${zone.id}-${date}-${displayIndex}` 
                        : `STAFF-${zone.id}-${date}-${displayIndex}`;
                    
                    const assignedId = zone.type === 'FLOOR' 
                        ? data.assignments.artists[slotId] 
                        : data.assignments.staff[slotId];
                    
                    const name = zone.type === 'FLOOR'
                        ? (data.artists.find(a => a.id === assignedId)?.name || 'OPEN')
                        : (data.staff.find(s => s.id === assignedId)?.name || 'OPEN');

                    if (name !== 'OPEN') {
                        if (zone.type === 'FLOOR') {
                            doc.setFillColor(14, 165, 233); // Sky Blue
                        } else {
                            doc.setFillColor(244, 63, 94); // Rose
                        }
                    } else {
                        doc.setFillColor(226, 232, 240); // Slate 200
                    }

                    if (barW > 0) {
                        doc.rect(barX, y + 2, barW, 6, 'F');
                        if (barW > 10) {
                            doc.setFontSize(7);
                            doc.setTextColor(name === 'OPEN' ? 100 : 255);
                            doc.text(name, barX + 1, y + 6, { maxWidth: barW - 2 });
                        }
                    }
                }
            });
        }

        // -------------------------
        // 2. DETAILED LISTS (Portrait, One Zone Per Page)
        // -------------------------
        
        activeZones.forEach((zone) => {
            doc.addPage('a4', 'portrait');

            const schedule = zone.schedule?.[date];
            if(!schedule) return;

            const themeColor = zone.type === 'FLOOR' ? [14, 165, 233] : [244, 63, 94]; 
            
            doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
            doc.rect(0, 0, 210, 25, 'F');
            
            doc.setTextColor(255);
            doc.setFontSize(22);
            doc.setFont('helvetica', 'bold');
            doc.text(zone.name.toUpperCase(), 14, 15);
            
            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            doc.text(`${dateStr}  |  ${eventName}`, 14, 21);
            doc.text(`${zone.type} SCHEDULE`, 196, 15, { align: 'right' });

            const slotCount = getEffectiveSlotCount(zone, date);
            const tableBody = [];

            for(let i=0; i<slotCount; i++) {
                const displayIndex = i + 1;
                const timeRange = getSlotTimes(schedule.start, schedule.end, slotCount, i);
                
                if (zone.type === 'FLOOR') {
                    const slotId = `ART-${zone.id}-${date}-${displayIndex}`;
                    const assignedId = data.assignments.artists[slotId];
                    const artist = data.artists.find(a => a.id === assignedId);
                    
                    // Logic for Rider Status in Table
                    let riderStatus = '-';
                    if (artist) {
                        if (artist.techDefaultAccepted) riderStatus = 'STD ACCEPTED';
                        else if (artist.techRider.length > 0) riderStatus = 'CUSTOM RIDER';
                        else riderStatus = 'PENDING';
                    }

                    tableBody.push([
                        timeRange,
                        artist ? artist.name : '--- OPEN ---',
                        artist ? artist.genre : '',
                        riderStatus
                    ]);
                } else {
                    const slotId = `STAFF-${zone.id}-${date}-${displayIndex}`;
                    const assignedId = data.assignments.staff[slotId];
                    const staff = data.staff.find(s => s.id === assignedId);

                    tableBody.push([
                        timeRange,
                        staff ? staff.name : '--- REQUIRED ---',
                        staff ? staff.role : 'ANY',
                        'Active',
                        ''
                    ]);
                }
            }

            const headRow = zone.type === 'FLOOR' 
                ? [['TIME', 'ARTIST', 'GENRE', 'RIDER STATUS']] // Fee Removed
                : [['SHIFT TIME', 'STAFF MEMBER', 'ROLE', 'STATUS', 'NOTES']];

            autoTable(doc, {
                startY: 35,
                head: headRow,
                body: tableBody,
                theme: 'grid',
                headStyles: { 
                    fillColor: themeColor as [number, number, number], 
                    textColor: 255, 
                    fontStyle: 'bold', 
                    cellPadding: 4
                },
                styles: { 
                    fontSize: 11, 
                    cellPadding: 4,
                    lineColor: [226, 232, 240]
                },
                alternateRowStyles: {
                    fillColor: [248, 250, 252]
                },
                columnStyles: { 
                    0: { fontStyle: 'bold', cellWidth: 35 } 
                }
            });

            const pageHeight = doc.internal.pageSize.height;
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(`Generated by NightOps Mission Control`, 14, pageHeight - 10);
            doc.text(`Page ${doc.getNumberOfPages()}`, 196, pageHeight - 10, { align: 'right' });
        });

        // -------------------------
        // 3. TECH RIDER MANIFEST (Portrait) - DETAILED
        // -------------------------
        const floors = activeZones.filter(z => z.type === 'FLOOR');
        if (floors.length > 0) {
            doc.addPage('a4', 'portrait');
            
            // Tech Header
            doc.setFillColor(80, 80, 80);
            doc.rect(0, 0, 210, 20, 'F');
            doc.setFontSize(16);
            doc.setTextColor(255);
            doc.setFont('helvetica', 'bold');
            doc.text(`TECHNICAL MANIFEST: ${dateStr.toUpperCase()}`, 10, 13);
            
            let currentY = 30;

            floors.forEach(floor => {
                 // Check if we need a new page (approx check)
                 if (currentY > 250) {
                     doc.addPage('a4', 'portrait');
                     currentY = 20;
                 }

                 doc.setFontSize(14);
                 doc.setTextColor(0);
                 doc.setFont('helvetica', 'bold');
                 doc.text(`STAGE: ${floor.name}`, 14, currentY);
                 currentY += 5;

                 const slotCount = getEffectiveSlotCount(floor, date);
                 const riderBody = [];

                 for(let i=0; i<slotCount; i++) {
                     const displayIndex = i + 1;
                     const schedule = floor.schedule?.[date];
                     // Re-calculate time range needed
                     const timeRange = getSlotTimes(schedule?.start || floor.start, schedule?.end || floor.end, slotCount, i);
                     const slotId = `ART-${floor.id}-${date}-${displayIndex}`;
                     const assignedId = data.assignments.artists[slotId];
                     const artist = data.artists.find(a => a.id === assignedId);

                     if (artist) {
                         let requirements = '';
                         if (artist.techDefaultAccepted) {
                             requirements = `✓ STANDARD SETUP ACCEPTED\n(Default: ${floor.defaultTechSpec || 'N/A'})`;
                             // Add any additional items if they exist even if standard accepted (hybrid)
                             if (artist.techRider && artist.techRider.length > 0) {
                                 requirements += `\n+ ADDITIONS: ${artist.techRider.join(', ')}`;
                             }
                         } else {
                             if (artist.techRider && artist.techRider.length > 0) {
                                 requirements = `⚠ CUSTOM: ${artist.techRider.join(', ')}`;
                             } else {
                                 requirements = 'PENDING INPUT';
                             }
                         }

                         riderBody.push([
                             timeRange,
                             artist.name,
                             requirements
                         ]);
                     }
                 }

                 if (riderBody.length > 0) {
                     autoTable(doc, {
                        startY: currentY,
                        head: [['TIME', 'ARTIST', 'REQUIREMENTS']],
                        body: riderBody,
                        theme: 'grid',
                        headStyles: { fillColor: [50, 50, 50], textColor: 255 },
                        styles: { fontSize: 10, cellPadding: 3 },
                        columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 40 } }
                     });
                     // @ts-ignore
                     currentY = doc.lastAutoTable.finalY + 15;
                 } else {
                     doc.setFontSize(10);
                     doc.setFont('helvetica', 'italic');
                     doc.setTextColor(150);
                     doc.text("No specific requirements logged.", 14, currentY + 5);
                     currentY += 20;
                 }
            });
        }
    });

    doc.save(`${eventName.replace(/\s/g, '_')}_MASTER_PLAN.pdf`);
  };

  // -- CALCULATIONS --
  const financials = useMemo(() => {
    let totalCapacity = 0;
    let artistCosts = 0;
    let staffCosts = 0;
    
    // We calculate costs across ALL days and ALL zones
    const allDates = data.eventConfig.activeDates || [data.eventConfig.date];

    allDates.forEach(date => {
        data.zones.forEach(z => {
            const schedule = z.schedule?.[date];
            const isActive = schedule ? schedule.active : z.active;

            if (!isActive) return;

            if(z.type === 'FLOOR' && z.capacity) totalCapacity += z.capacity;
            
            const slotCount = getEffectiveSlotCount(z, date);

            // Calculate assigned artist costs for this floor for this DATE
            if(z.type === 'FLOOR') {
                for(let i=1; i<=slotCount; i++) {
                    const slotId = `ART-${z.id}-${date}-${i}`;
                    const artistId = data.assignments.artists[slotId];
                    if(artistId) {
                        const artist = data.artists.find(a => a.id === artistId);
                        if(artist) artistCosts += artist.wage;
                    }
                }
            }

            // Calculate staff costs
            if(z.type === 'BAR') {
                for(let i=1; i<=slotCount; i++) {
                    const slotId = `STAFF-${z.id}-${date}-${i}`;
                    const staffId = data.assignments.staff[slotId];
                    const staffWage = staffId ? data.staff.find(s => s.id === staffId)?.wage || 16.50 : 16.50;
                    
                    const scheduleStart = schedule?.start || z.start;
                    const scheduleEnd = schedule?.end || z.end;
                    const totalHours = calculateDurationHours(scheduleStart, scheduleEnd);
                    const avgShiftLength = totalHours / slotCount;
                    
                    staffCosts += (staffWage * avgShiftLength);
                }
            }
        });
    });

    const revenue = totalCapacity * data.eventConfig.ticketPrice;
    const totalCosts = artistCosts + staffCosts;
    const net = revenue - totalCosts;

    return { revenue, totalCosts, net, totalCapacity };
  }, [data, selectedDate]); 

  const breakEven = useMemo(() => {
      const price = data.eventConfig.ticketPrice;
      if (!price || price <= 0) return { tickets: 0, percent: 0, impossible: false };

      const ticketsNeeded = Math.ceil(financials.totalCosts / price);
      const percent = financials.totalCapacity > 0 
          ? Math.round((ticketsNeeded / financials.totalCapacity) * 100) 
          : 0;
          
      return { 
          tickets: ticketsNeeded, 
          percent, 
          impossible: ticketsNeeded > financials.totalCapacity 
      };
  }, [financials.totalCosts, financials.totalCapacity, data.eventConfig.ticketPrice]);

  const techRequirements = useMemo(() => {
      const activeFloors = data.zones.filter(z => z.type === 'FLOOR'); 
      let reqs: {floor: string, items: string[]}[] = [];
      const allDates = data.eventConfig.activeDates || [data.eventConfig.date];

      activeFloors.forEach(f => {
          let items: string[] = [];
          allDates.forEach(date => {
              const schedule = f.schedule?.[date];
              if (schedule && !schedule.active) return;
              
              const slots = getEffectiveSlotCount(f, date);
              
              for(let i=1; i<=slots; i++) {
                const slotId = `ART-${f.id}-${date}-${i}`;
                const artistId = data.assignments.artists[slotId];
                if(artistId) {
                    const artist = data.artists.find(a => a.id === artistId);
                    if(artist) {
                        if (artist.techDefaultAccepted) {
                            // Optionally track that standard was accepted? For now, we only list custom items
                            if (artist.techRider && artist.techRider.length > 0) items.push(...artist.techRider);
                        } else {
                            items.push(...artist.techRider);
                        }
                    }
                }
              }
          });
          if(items.length > 0) reqs.push({ floor: f.name, items: [...new Set(items)] });
      });
      return reqs;
  }, [data]);

  // -- RENDERERS --
  const renderLane = (zone: VenueZone) => {
      const schedule = zone.schedule?.[selectedDate] || { 
          active: zone.active, 
          start: zone.start, 
          end: zone.end 
      };

      if (!schedule.active) return null;

      const isFloor = zone.type === 'FLOOR';
      const slotCount = getEffectiveSlotCount(zone, selectedDate);
      
      const laneColor = isFloor ? 'border-sky-500' : 'border-rose-500';
      const laneTitleColor = isFloor ? 'text-sky-600' : 'text-rose-600';
      const slotBaseStyle = "min-w-[190px] h-[150px] border-2 border-dashed rounded-xl p-3 flex flex-col justify-between transition-all hover:-translate-y-1 cursor-pointer bg-white group relative overflow-hidden";

      const slots = [];
      // Loop is 0-indexed for calculation, but we display 1-indexed
      for(let i=0; i<slotCount; i++) {
          const displayIndex = i + 1;
          const slotId = isFloor ? `ART-${zone.id}-${selectedDate}-${displayIndex}` : `STAFF-${zone.id}-${selectedDate}-${displayIndex}`;
          const assignedId = isFloor ? data.assignments.artists[slotId] : data.assignments.staff[slotId];
          const timeRange = getSlotTimes(schedule.start, schedule.end, slotCount, i);
          
          let content = null;
          let isAssigned = false;

          if(isFloor) {
              const artist = data.artists.find(a => a.id === assignedId);
              isAssigned = !!artist;
              // Get current guest count for THIS EVENT
              const currentEventGuests = artist ? (data.guestLists[artist.id] || []) : [];

              content = (
                  <>
                    <div className="flex justify-between items-start">
                        <span className="text-[9px] font-black text-slate-300 group-hover:text-slate-400 uppercase tracking-widest">Slot #{displayIndex}</span>
                        <div className="flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded">
                            <Clock size={8} className="text-slate-400" />
                            <span className="text-[9px] font-mono font-bold text-slate-500">{timeRange}</span>
                        </div>
                    </div>
                    
                    <div className="mt-1">
                        <p className={`text-xs font-black uppercase truncate ${isAssigned ? 'text-slate-900' : 'text-slate-300'}`}>
                            {artist ? artist.name : 'ALLOCATE ARTIST'}
                        </p>
                        <p className="text-[9px] font-mono text-sky-600 font-bold">{artist ? `€ ${artist.wage.toLocaleString()}` : 'PENDING'}</p>
                    </div>

                    <div className="mt-auto pt-2 border-t border-slate-100 space-y-2">
                        {/* GL Control */}
                        {artist && (
                            <div className="flex items-center justify-between" onClick={e => e.stopPropagation()}>
                                <label className="text-[8px] font-black uppercase text-slate-400">Guestlist ({currentEventGuests.length})</label>
                                <div className="flex items-center gap-1">
                                    <button 
                                        onClick={() => updateArtistGL(artist.id, Math.max(0, artist.glAllowance - 1))}
                                        className="w-4 h-4 flex items-center justify-center bg-slate-100 rounded text-slate-600 text-[10px] hover:bg-slate-200"
                                    >-</button>
                                    <span className="text-[10px] font-mono font-bold w-4 text-center">{artist.glAllowance}</span>
                                    <button 
                                        onClick={() => updateArtistGL(artist.id, artist.glAllowance + 1)}
                                        className="w-4 h-4 flex items-center justify-center bg-slate-100 rounded text-slate-600 text-[10px] hover:bg-slate-200"
                                    >+</button>
                                </div>
                            </div>
                        )}

                        <div className="flex justify-between items-center">
                            <div className="flex gap-1 items-center">
                                {artist && (
                                    <>
                                        <button 
                                            className="px-1.5 py-0.5 bg-white border border-sky-200 text-sky-600 rounded text-[8px] uppercase font-black hover:bg-sky-50"
                                            onClick={(e) => { e.stopPropagation(); onPortalClick(artist.id); }}
                                        >
                                            Portal
                                        </button>
                                        <button 
                                            className="p-0.5 text-slate-400 hover:text-sky-600 transition-colors"
                                            title="Copy Portal Link"
                                            onClick={(e) => { e.stopPropagation(); copyPortalLink(artist.id, artist.name); }}
                                        >
                                            <Share2 size={12} />
                                        </button>
                                    </>
                                )}
                            </div>
                            <div className={`w-2 h-2 rounded-full ${isAssigned ? 'bg-sky-500 shadow-lg shadow-sky-200' : 'bg-slate-200'}`}></div>
                        </div>
                    </div>
                  </>
              );
          } else {
              const staff = data.staff.find(s => s.id === assignedId);
              isAssigned = !!staff;
              content = (
                <>
                  <div className="flex justify-between items-start">
                        <span className="text-[9px] font-black text-slate-300 group-hover:text-slate-400 uppercase tracking-widest">Unit #{displayIndex}</span>
                        <div className="flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded">
                            <Clock size={8} className="text-slate-400" />
                            <span className="text-[9px] font-mono font-bold text-slate-500">{timeRange}</span>
                        </div>
                  </div>
                  
                  <div className="mt-auto">
                    <p className={`text-xs font-black uppercase truncate ${isAssigned ? 'text-slate-900' : 'text-slate-300'}`}>
                        {staff ? staff.name : 'DEPLOY STAFF'}
                    </p>
                    <div className="flex justify-between items-center text-[9px] font-mono mt-2">
                        <span className="text-rose-500 font-bold">{staff ? staff.role : 'REQUIRED'}</span>
                        <div className={`w-2 h-2 rounded-full ${isAssigned ? 'bg-rose-500 shadow-lg shadow-rose-200' : 'bg-slate-200'}`}></div>
                    </div>
                  </div>
                </>
              );
          }

          slots.push(
              <div 
                key={slotId} 
                onClick={() => onAssignSlot(slotId, isFloor ? 'ARTIST' : 'STAFF')}
                className={`${slotBaseStyle} ${isAssigned ? (isFloor ? 'border-sky-500 bg-sky-50/30 border-solid' : 'border-rose-500 bg-rose-50/30 border-solid') : 'border-slate-200 hover:border-slate-300'}`}
              >
                  {content}
              </div>
          );
      }

      return (
          <div key={zone.id} className="mb-8 animate-in fade-in duration-300">
              <div className={`flex items-center gap-3 mb-4 pl-3 border-l-4 ${laneColor}`}>
                <h4 className={`text-xs font-black uppercase tracking-widest ${laneTitleColor}`}>{zone.name}</h4>
                <Badge>{schedule.start} - {schedule.end}</Badge>
                <span className="text-[9px] font-mono text-slate-400 bg-slate-50 px-1.5 rounded ml-2">
                    {slotCount} {isFloor ? 'Slots' : 'Staff'}
                </span>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-4 px-1 custom-scrollbar">
                  {slots}
              </div>
          </div>
      );
  };

  return (
    <div className="grid grid-cols-12 gap-8 h-full pb-20 animate-in fade-in duration-500">
      {/* SIDEBAR */}
      <div className="col-span-12 lg:col-span-3 space-y-6">
          <StealthPanel title="Operational_Config">
            <div className="space-y-4">
                <div className="border-b border-slate-100 pb-4 mb-4">
                    <p className="text-[9px] text-slate-400 uppercase font-bold tracking-wider mb-1">Event Designation</p>
                    <p className="text-sm font-black text-slate-900 uppercase">{data.eventConfig.name}</p>
                    <div className="flex items-center gap-2 mt-2">
                         <div className="text-[9px] font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-500 flex items-center gap-1">
                            <Calendar size={10} /> {new Date(data.eventConfig.date).toLocaleDateString()}
                         </div>
                         <div className="text-[9px] font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-500 flex items-center gap-1">
                            <CalendarDays size={10} /> {data.eventConfig.activeDates?.length || 1} Days
                         </div>
                    </div>
                </div>

                <div className="border-b border-slate-100 pb-4 mb-4">
                    <Button fullWidth onClick={handleExportPDF} icon={Download} className="bg-slate-800 hover:bg-slate-900">
                        Export Master Plans (PDF)
                    </Button>
                </div>

                <Input label="Ticket Price (€)" type="number" value={data.eventConfig.ticketPrice} onChange={(e) => updateConfig('ticketPrice', parseFloat(e.target.value))} className="font-mono text-sky-600 font-bold" />
                
                <div className="pt-2">
                    <label className="text-[9px] text-slate-400 uppercase font-black block mb-2 tracking-widest">
                        Zone Config: {new Date(selectedDate).toLocaleDateString(undefined, {weekday: 'short', month: 'short', day:'numeric'})}
                    </label>
                    <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
                        {data.zones.map(z => {
                             const schedule = z.schedule?.[selectedDate] || { active: z.active, start: z.start, end: z.end, customSlotCount: undefined };
                             
                             // Calculate current duration derived from count or defaults for the input placeholder/value
                             const totalHours = calculateDurationHours(schedule.start, schedule.end);
                             const currentCount = getEffectiveSlotCount(z, selectedDate);
                             const isEditing = editingDurationZoneId === z.id;
                             
                             // Duration for display (in minutes for artists, hours for staff)
                             let currentDuration = 0;
                             if(totalHours > 0) {
                                 if (z.type === 'FLOOR') {
                                     currentDuration = Math.round((totalHours * 60) / currentCount);
                                 } else {
                                     currentDuration = parseFloat((totalHours / currentCount).toFixed(1));
                                 }
                             } else {
                                 currentDuration = z.type === 'FLOOR' ? data.venueDefaults.slotDuration : data.venueDefaults.shiftLength;
                             }

                             return (
                                <div key={z.id} className={`p-3 border rounded-lg transition-all ${schedule.active ? 'bg-slate-50 border-slate-200' : 'bg-slate-50/50 border-slate-100 opacity-70'}`}>
                                    <div className="flex items-center justify-between mb-2">
                                        <div className="flex items-center gap-2">
                                            <input 
                                                type="checkbox" 
                                                checked={schedule.active} 
                                                onChange={(e) => updateDaySchedule(z.id, 'active', e.target.checked)}
                                                className="w-3 h-3 cursor-pointer"
                                            />
                                            <span className="text-[10px] font-black uppercase text-slate-700">{z.name}</span>
                                        </div>
                                        <Badge color={z.type === 'FLOOR' ? 'sky' : 'rose'}>{z.type}</Badge>
                                    </div>
                                    {schedule.active && (
                                        <div className="space-y-2 mt-2">
                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label className="text-[7px] font-bold text-slate-400 uppercase block">Start</label>
                                                    <input type="time" value={schedule.start} onChange={e => updateDaySchedule(z.id, 'start', e.target.value)} className="w-full text-[9px] bg-white border border-slate-200 rounded px-1 py-0.5" />
                                                </div>
                                                <div>
                                                    <label className="text-[7px] font-bold text-slate-400 uppercase block">End</label>
                                                    <input type="time" value={schedule.end} onChange={e => updateDaySchedule(z.id, 'end', e.target.value)} className="w-full text-[9px] bg-white border border-slate-200 rounded px-1 py-0.5" />
                                                </div>
                                            </div>
                                            <div className="pt-1 border-t border-slate-200/50 mt-1">
                                                <div className="flex justify-between items-center mb-1">
                                                    <label className="text-[7px] font-bold text-slate-400 uppercase block">Duration Control</label>
                                                    <div className="flex items-center gap-1">
                                                        <span className="text-[8px] font-mono text-slate-400">{currentCount} {z.type === 'FLOOR' ? 'Slots' : 'Staff'}</span>
                                                        <button 
                                                            onClick={() => setEditingDurationZoneId(isEditing ? null : z.id)} 
                                                            className={`text-[8px] p-0.5 rounded ${isEditing ? 'bg-amber-100 text-amber-600' : 'text-slate-300 hover:text-sky-500'}`}
                                                            title={isEditing ? "Lock" : "Override Standard"}
                                                        >
                                                            {isEditing ? <Unlock size={8} /> : <Lock size={8} />}
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    {isEditing ? (
                                                        <input 
                                                            type="number" 
                                                            step={z.type === 'FLOOR' ? "5" : "0.5"}
                                                            placeholder={z.type === 'FLOOR' ? `${data.venueDefaults.slotDuration} min` : `${data.venueDefaults.shiftLength} hrs`}
                                                            value={currentDuration}
                                                            onChange={(e) => handleDurationChange(z.id, parseFloat(e.target.value))}
                                                            className="w-full text-[10px] bg-amber-50 border border-amber-300 rounded px-1 py-0.5 font-mono text-center text-amber-800 font-bold"
                                                        />
                                                    ) : (
                                                         <div className="w-full text-[10px] bg-slate-50 border border-slate-100 rounded px-1 py-0.5 font-mono text-center text-slate-400 font-bold">
                                                            {currentDuration}
                                                         </div>
                                                    )}
                                                    <span className="text-[8px] font-bold text-slate-400">
                                                        {z.type === 'FLOOR' ? 'Min/Slot' : 'Hr/Shift'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                             );
                        })}
                    </div>
                </div>
            </div>
          </StealthPanel>

          <StealthPanel title="Financial_Forecast" accentColor="#10b981" className="bg-emerald-50/50">
             <div className="space-y-3 font-mono text-xs">
                 <div className="flex justify-between">
                     <span className="text-slate-500 font-bold uppercase text-[9px]">Potential Revenue</span>
                     <span className="text-emerald-700 font-bold">€ {financials.revenue.toLocaleString()}</span>
                 </div>
                 <div className="flex justify-between">
                     <span className="text-slate-500 font-bold uppercase text-[9px]">Operational Cost</span>
                     <span className="text-rose-600 font-bold">€ {financials.totalCosts.toLocaleString()}</span>
                 </div>
                 <div className="border-t border-emerald-200 pt-3 flex justify-between">
                     <span className="text-slate-900 font-black uppercase text-[10px]">Net Projection</span>
                     <span className="text-slate-900 font-black">€ {financials.net.toLocaleString()}</span>
                 </div>
                 
                 {/* Break Even Analysis */}
                 <div className="mt-4 pt-3 border-t border-emerald-200/50">
                    <div className="flex justify-between items-center mb-1">
                        <span className="text-[9px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1">
                            <Target size={10} /> Break-Even
                        </span>
                        {data.eventConfig.ticketPrice > 0 ? (
                            <span className={`text-[10px] font-mono font-bold ${breakEven.impossible ? 'text-rose-600' : 'text-amber-600'}`}>
                                {breakEven.tickets.toLocaleString()} Tix
                            </span>
                        ) : (
                            <span className="text-[9px] font-mono text-slate-400">PRICE REQ.</span>
                        )}
                    </div>
                    
                    {data.eventConfig.ticketPrice > 0 && (
                        <div className="space-y-1">
                            <div className="h-1.5 w-full bg-emerald-900/10 rounded-full overflow-hidden">
                                <div 
                                    className={`h-full rounded-full transition-all duration-500 ${breakEven.impossible ? 'bg-rose-500' : 'bg-amber-400'}`} 
                                    style={{ width: `${Math.min(breakEven.percent, 100)}%` }}
                                />
                            </div>
                            <div className="flex justify-between">
                                <p className="text-[8px] font-mono text-slate-400 uppercase">
                                    {breakEven.impossible ? 'OVER CAPACITY' : 'OF CAPACITY'}
                                </p>
                                <p className="text-[8px] font-mono text-slate-500 font-bold">
                                    {breakEven.percent}%
                                </p>
                            </div>
                        </div>
                    )}
                 </div>
             </div>
          </StealthPanel>

          {techRequirements.length > 0 && (
             <StealthPanel title="Tech_Aggregator" accentColor="#f43f5e">
                <div className="space-y-4">
                    {techRequirements.map((req, i) => (
                        <div key={i}>
                            <p className="text-[9px] font-black uppercase border-b border-slate-100 mb-2 pb-1 text-slate-800">{req.floor}</p>
                            <div className="flex flex-wrap gap-1">
                                {req.items.map((item, j) => (
                                    <Badge key={j} color="slate">{item}</Badge>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
             </StealthPanel>
          )}
      </div>

      {/* TIMELINE */}
      <div className="col-span-12 lg:col-span-9">
        <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 bg-slate-900 rounded-sm rotate-45"></span>
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">/ Planung &amp; Ablauf</h2>
            </div>
            
            {/* Day Selector */}
            {(data.eventConfig.activeDates && data.eventConfig.activeDates.length > 1) && (
                <div className="flex bg-white rounded-lg p-1 border border-slate-200 shadow-sm">
                    {data.eventConfig.activeDates.map((date, index) => (
                        <button
                            key={date}
                            onClick={() => setSelectedDate(date)}
                            className={`px-4 py-1.5 text-[10px] font-black uppercase rounded-md transition-all ${selectedDate === date ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                        >
                            Day {index + 1}
                        </button>
                    ))}
                </div>
            )}
        </div>
        
        <div className="mb-4">
             <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-100 rounded text-slate-500 text-[10px] font-bold uppercase tracking-widest border border-slate-200">
                <CalendarDays size={12} />
                Selected: {new Date(selectedDate).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
             </div>
        </div>

        <div className="space-y-8">
             {data.zones.filter(z => {
                 const schedule = z.schedule?.[selectedDate] || { active: z.active };
                 return schedule.active;
             }).length === 0 ? (
                 <div className="p-20 border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-slate-400 animate-in zoom-in-95">
                     <Layers size={48} className="mb-4 opacity-20" />
                     <p className="text-xs font-black uppercase tracking-[0.2em]">No Active Zones for this date.</p>
                     <p className="text-[10px] mt-2">Activate zones in the Operational Config panel.</p>
                 </div>
             ) : (
                 data.zones.map(renderLane)
             )}
        </div>
      </div>
    </div>
  );
};