// API Configuration
const OPENWEATHER_API_KEY = '752406cbf365a50d94cb4b71f1a7a9aa';
const LATITUDE = 23.3330; // Purulia latitude
const LONGITUDE = 86.3660; // Purulia longitude

// Google Apps Script Endpoint
const APP_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwQEveW3GyhwL9r1C9MhtqQsHlpPXQXbJrhJ9Ur0sNqRKzVGIp7UKRWPDylsCY94zl4Ig/exec';

// DOM Elements
const dateTimeEl = document.getElementById('dateTime');
const currentTempEl = document.getElementById('current-temp');
const highTempEl = document.getElementById('high-temp');
const lowTempEl = document.getElementById('low-temp');
const humidityEl = document.getElementById('humidity');
const pressureEl = document.getElementById('pressure');
const uvIndexEl = document.getElementById('uv-index');
const aqiEl = document.getElementById('aqi');
const coLevelEl = document.getElementById('co-level');
const pm25El = document.getElementById('pm25');
const pm10El = document.getElementById('pm10');
const windSpeedEl = document.getElementById('wind-speed');
const windDirectionEl = document.getElementById('wind-direction');
const windAngleEl = document.getElementById('wind-angle');
const windGustEl = document.getElementById('wind-gust');
const compassWindSpeedEl = document.getElementById('compass-wind-speed');
const needleEl = document.getElementById('needle');
const thermometerEl = document.getElementById('thermometer-mercury');
const currentRainfallEl = document.getElementById('current-rainfall');
const sunriseEl = document.getElementById('sunrise-time');
const sunsetEl = document.getElementById('sunset-time');

// Temperature Chart
let temperatureChart;

// Data Sources Configuration
const DATA_SOURCES = {
    FROM_SHEETS: ['temperature', 'highTemp', 'lowTemp', 'humidity', 'pressure', 'uvIndex'],
    FROM_OPENWEATHER: ['pm25', 'pm10', 'coLevel', 'windSpeed', 'windDirection', 'windGust', 'rainfall', 'aqi', 'sunrise', 'sunset']
};

// Cache for data
let weatherDataCache = {
    sheetsData: null,
    openWeatherData: null,
    lastUpdated: null
};

// Date and Time Display
function displayDateTime() {
    const now = new Date();
    const options = {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata'
    };
    dateTimeEl.textContent = now.toLocaleDateString('en-IN', options);
}

// Calculate AQI based on PM2.5 and PM10 (Indian Standard)
function calculateAQI(pm25, pm10) {
    // Breakpoints for PM2.5 (µg/m³)
    const pm25Breakpoints = [0, 30, 60, 90, 120, 250, 500];
    const pm25AQI = [0, 50, 100, 200, 300, 400, 500];
    
    // Breakpoints for PM10 (µg/m³)
    const pm10Breakpoints = [0, 50, 100, 250, 350, 430, 500];
    const pm10AQI = [0, 50, 100, 200, 300, 400, 500];

    // Calculate sub-indices
    const pm25SubIndex = calculateSubIndex(pm25, pm25Breakpoints, pm25AQI);
    const pm10SubIndex = calculateSubIndex(pm10, pm10Breakpoints, pm10AQI);

    // AQI is the maximum of the sub-indices
    return Math.max(pm25SubIndex, pm10SubIndex);
}

function calculateSubIndex(value, breakpoints, aqiValues) {
    if (value <= breakpoints[0]) return 0;

    for (let i = 1; i < breakpoints.length; i++) {
        if (value <= breakpoints[i]) {
            const bpLow = breakpoints[i - 1];
            const bpHigh = breakpoints[i];
            const aqiLow = aqiValues[i - 1];
            const aqiHigh = aqiValues[i];

            return Math.round(((aqiHigh - aqiLow) / (bpHigh - bpLow)) * (value - bpLow) + aqiLow);
        }
    }

    return aqiValues[aqiValues.length - 1];
}

// Fetch Data from Google Sheets
async function fetchSheetsData() {
    try {
        console.log('Fetching data from Google Sheets...');
        const response = await fetch(APP_SCRIPT_URL);
        
        if (!response.ok) {
            throw new Error(`Google Sheets API error: ${response.status}`);
        }
        
        const result = await response.json();
        
        if (result.status === 'success' && result.data.length > 0) {
            const latestData = result.data[0];
            
            // Map columns based on your sheet structure
            // Assuming columns: K, L, M, N, O, P are temp, humidity, highTemp, lowTemp, pressure, uvIndex
            const sheetsData = {
                temperature: parseFloat(latestData[0]) || null,  // Column K
                humidity: parseFloat(latestData[1]) || null,     // Column L
                highTemp: parseFloat(latestData[2]) || null,     // Column M
                lowTemp: parseFloat(latestData[3]) || null,      // Column N
                pressure: parseFloat(latestData[4]) || null,     // Column O
                uvIndex: parseFloat(latestData[5]) || null       // Column P
            };
            
            console.log('Sheets data fetched:', sheetsData);
            weatherDataCache.sheetsData = sheetsData;
            return sheetsData;
        } else {
            throw new Error('No data available in sheet');
        }
    } catch (error) {
        console.error('Error fetching Google Sheets data:', error);
        weatherDataCache.sheetsData = null;
        return null;
    }
}

// Fetch Data from OpenWeather
async function fetchOpenWeatherData() {
    try {
        console.log('Fetching data from OpenWeather...');
        
        // Fetch current weather
        const weatherResponse = await fetch(
            `https://api.openweathermap.org/data/2.5/weather?lat=${LATITUDE}&lon=${LONGITUDE}&units=metric&appid=${OPENWEATHER_API_KEY}`
        );
        
        if (!weatherResponse.ok) {
            throw new Error(`Weather API error: ${weatherResponse.status}`);
        }
        
        const weatherData = await weatherResponse.json();
        
        // Fetch air quality data
        const airQualityResponse = await fetch(
            `https://api.openweathermap.org/data/2.5/air_pollution?lat=${LATITUDE}&lon=${LONGITUDE}&appid=${OPENWEATHER_API_KEY}`
        );
        
        let airQualityData = null;
        if (airQualityResponse.ok) {
            airQualityData = await airQualityResponse.json();
        }
        
        // Process weather data
        const openWeatherData = {
            // Wind data
            windSpeed: (weatherData.wind.speed * 3.6).toFixed(1), // m/s to km/h
            windGust: weatherData.wind.gust ? (weatherData.wind.gust * 3.6).toFixed(1) : (weatherData.wind.speed * 3.6).toFixed(1),
            windDirection: weatherData.wind.deg || 0,
            
            // Rain data
            rainfall: weatherData.rain ? (weatherData.rain["1h"] || 0) : 0,
            
            // Sun times
            sunrise: weatherData.sys.sunrise,
            sunset: weatherData.sys.sunset,
            
            // Air quality data
            pm25: airQualityData?.list?.[0]?.components?.pm2_5 || 0,
            pm10: airQualityData?.list?.[0]?.components?.pm10 || 0,
            coLevel: airQualityData?.list?.[0]?.components?.co ? 
                    (airQualityData.list[0].components.co / 1000).toFixed(3) : 0, // Convert to ppm
            aqi: airQualityData?.list?.[0]?.main?.aqi || 1,
            
            // Weather condition
            weatherCondition: weatherData.weather[0]?.main || 'Clear',
            weatherDescription: weatherData.weather[0]?.description || 'clear sky',
            
            // Additional data as backup
            temperatureBackup: weatherData.main.temp,
            humidityBackup: weatherData.main.humidity,
            pressureBackup: weatherData.main.pressure
        };
        
        console.log('OpenWeather data fetched:', openWeatherData);
        weatherDataCache.openWeatherData = openWeatherData;
        return openWeatherData;
        
    } catch (error) {
        console.error('Error fetching OpenWeather data:', error);
        weatherDataCache.openWeatherData = null;
        return null;
    }
}

// Combine data from both sources
async function fetchAllWeatherData() {
    try {
        console.log('Fetching combined weather data...');
        
        // Fetch data from both sources in parallel
        const [sheetsData, openWeatherData] = await Promise.all([
            fetchSheetsData(),
            fetchOpenWeatherData()
        ]);
        
        // Combine data with priority
        const combinedData = {};
        
        // Add data from Google Sheets (priority source)
        if (sheetsData) {
            DATA_SOURCES.FROM_SHEETS.forEach(key => {
                if (sheetsData[key] !== null && sheetsData[key] !== undefined) {
                    combinedData[key] = sheetsData[key];
                }
            });
        }
        
        // Add data from OpenWeather
        if (openWeatherData) {
            DATA_SOURCES.FROM_OPENWEATHER.forEach(key => {
                if (openWeatherData[key] !== null && openWeatherData[key] !== undefined) {
                    combinedData[key] = openWeatherData[key];
                }
            });
            
            // Fill missing sheets data with OpenWeather backup
            if (!sheetsData) {
                combinedData.temperature = openWeatherData.temperatureBackup;
                combinedData.humidity = openWeatherData.humidityBackup;
                combinedData.pressure = openWeatherData.pressureBackup;
                // Generate realistic high/low temps
                combinedData.highTemp = (combinedData.temperature + 5).toFixed(1);
                combinedData.lowTemp = (combinedData.temperature - 5).toFixed(1);
                combinedData.uvIndex = calculateUVIndexFromTime();
            }
        }
        
        // Ensure all required fields have values
        ensureDataCompleteness(combinedData);
        
        // Calculate AQI if not provided
        if (!combinedData.aqi || combinedData.aqi === 1) {
            combinedData.aqi = calculateAQI(combinedData.pm25 || 0, combinedData.pm10 || 0);
        }
        
        // Update timestamp
        weatherDataCache.lastUpdated = new Date().toISOString();
        
        console.log('Combined data ready:', combinedData);
        updateWeatherDisplay(combinedData);
        
        // Update temperature chart
        updateTemperatureChartWithData(combinedData);
        
    } catch (error) {
        console.error('Error in fetchAllWeatherData:', error);
        // Use cached data if available
        if (weatherDataCache.sheetsData || weatherDataCache.openWeatherData) {
            console.log('Using cached data due to error');
            updateWeatherDisplay(getCombinedDataFromCache());
        } else {
            console.log('Using sample data');
            updateWeatherDisplay(getSampleData());
        }
    }
}

// Ensure data completeness
function ensureDataCompleteness(data) {
    const defaults = {
        temperature: 25.0,
        highTemp: 30.0,
        lowTemp: 20.0,
        humidity: 60,
        pressure: 1013,
        uvIndex: 0,
        pm25: 35,
        pm10: 55,
        coLevel: 0.5,
        windSpeed: 5.0,
        windGust: 7.0,
        windDirection: 180,
        rainfall: 0,
        aqi: 100,
        sunrise: getDefaultSunTime('sunrise'),
        sunset: getDefaultSunTime('sunset')
    };
    
    Object.keys(defaults).forEach(key => {
        if (data[key] === undefined || data[key] === null) {
            data[key] = defaults[key];
        }
    });
}

// Get default sun time
function getDefaultSunTime(type) {
    const now = new Date();
    const timestamp = Math.floor(now.getTime() / 1000);
    
    if (type === 'sunrise') {
        // Default sunrise at 6:00 AM
        const sunrise = new Date(now);
        sunrise.setHours(6, 0, 0, 0);
        return Math.floor(sunrise.getTime() / 1000);
    } else {
        // Default sunset at 6:00 PM
        const sunset = new Date(now);
        sunset.setHours(18, 0, 0, 0);
        return Math.floor(sunset.getTime() / 1000);
    }
}

// Calculate UV Index based on time of day
function calculateUVIndexFromTime() {
    const now = new Date();
    const hour = now.getHours();
    
    // Peak UV around noon (12 PM)
    const peakUV = 8;
    const hourFromNoon = Math.abs(hour - 12);
    const uvIndex = Math.max(1, peakUV - (hourFromNoon * 0.5));
    
    return parseFloat(uvIndex.toFixed(1));
}

// Get combined data from cache
function getCombinedDataFromCache() {
    const data = {};
    
    // Add cached sheets data
    if (weatherDataCache.sheetsData) {
        Object.assign(data, weatherDataCache.sheetsData);
    }
    
    // Add cached OpenWeather data
    if (weatherDataCache.openWeatherData) {
        Object.assign(data, weatherDataCache.openWeatherData);
    }
    
    ensureDataCompleteness(data);
    return data;
}

// Update all weather displays
function updateWeatherDisplay(data) {
    console.log('Updating display with data:', data);
    
    // Temperature
    currentTempEl.textContent = `${parseFloat(data.temperature).toFixed(1)}°C`;
    highTempEl.textContent = `${parseFloat(data.highTemp).toFixed(1)}°C`;
    lowTempEl.textContent = `${parseFloat(data.lowTemp).toFixed(1)}°C`;
    
    // Update thermometer
    updateThermometer(data.temperature);
    
    // Other metrics from sheets
    humidityEl.textContent = `${parseFloat(data.humidity).toFixed(0)}%`;
    pressureEl.textContent = `${parseFloat(data.pressure).toFixed(0)} hPa`;
    uvIndexEl.textContent = parseFloat(data.uvIndex).toFixed(1);
    
    // Air quality metrics from OpenWeather
    aqiEl.textContent = parseFloat(data.aqi).toFixed(0);
    coLevelEl.textContent = `${parseFloat(data.coLevel).toFixed(2)} ppm`;
    pm25El.textContent = `${parseFloat(data.pm25).toFixed(1)} µg/m³`;
    pm10El.textContent = `${parseFloat(data.pm10).toFixed(1)} µg/m³`;
    currentRainfallEl.textContent = `${parseFloat(data.rainfall).toFixed(1)} mm`;
    
    // Update colors
    updateAQIColor(data.aqi);
    updateUVColor(data.uvIndex);
    
    // Wind data from OpenWeather
    windSpeedEl.textContent = `${parseFloat(data.windSpeed).toFixed(1)} km/h`;
    windGustEl.textContent = `${parseFloat(data.windGust).toFixed(1)} km/h`;
    compassWindSpeedEl.textContent = parseFloat(data.windSpeed).toFixed(0);
    
    // Convert wind direction
    let windDegrees = parseFloat(data.windDirection);
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                       'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(windDegrees / 22.5) % 16;
    const compassDir = directions[index];
    
    windDirectionEl.textContent = `${compassDir} ${Math.round(windDegrees)}°`;
    windAngleEl.textContent = `${Math.round(windDegrees)}°`;
    needleEl.style.transform = `translate(-50%, -100%) rotate(${windDegrees}deg)`;
    
    // Update sun times
    updateSunTimes(data.sunrise, data.sunset);
    
    // Show data source
    showDataSourceInfo();
}

// Show data source information
function showDataSourceInfo() {
    const sourceInfo = document.createElement('div');
    sourceInfo.style.cssText = `
        text-align: center;
        font-size: 12px;
        color: rgba(255,255,255,0.6);
        margin-top: 10px;
        padding: 5px;
        border-top: 1px solid rgba(255,255,255,0.1);
    `;
    
    const sources = [];
    if (weatherDataCache.sheetsData) sources.push('Google Sheets');
    if (weatherDataCache.openWeatherData) sources.push('OpenWeather');
    
    sourceInfo.textContent = `Data Sources: ${sources.join(' + ')} | Last Updated: ${new Date().toLocaleTimeString('en-IN', {timeZone: 'Asia/Kolkata'})}`;
    
    // Remove existing source info if any
    const existingInfo = document.querySelector('.data-source-info');
    if (existingInfo) existingInfo.remove();
    
    sourceInfo.className = 'data-source-info';
    document.querySelector('.container').appendChild(sourceInfo);
}

// Update AQI display color
function updateAQIColor(aqi) {
    const aqiValue = parseFloat(aqi);
    let color = '#4caf50'; // Good (0-50)
    
    if (aqiValue > 50 && aqiValue <= 100) {
        color = '#ffeb3b'; // Satisfactory (51-100)
    } else if (aqiValue > 100 && aqiValue <= 200) {
        color = '#ff9800'; // Moderate (101-200)
    } else if (aqiValue > 200 && aqiValue <= 300) {
        color = '#f44336'; // Poor (201-300)
    } else if (aqiValue > 300 && aqiValue <= 400) {
        color = '#9c27b0'; // Very Poor (301-400)
    } else if (aqiValue > 400) {
        color = '#795548'; // Severe (401-500)
    }
    
    aqiEl.style.color = color;
    aqiEl.style.textShadow = `0 0 8px ${color}`;
}

// Update UV Index color
function updateUVColor(uvIndex) {
    const uvValue = parseFloat(uvIndex);
    let color = '#4caf50'; // Low (0-2)
    
    if (uvValue > 2 && uvValue <= 5) {
        color = '#ffeb3b'; // Moderate (3-5)
    } else if (uvValue > 5 && uvValue <= 7) {
        color = '#ff9800'; // High (6-7)
    } else if (uvValue > 7 && uvValue <= 10) {
        color = '#f44336'; // Very High (8-10)
    } else if (uvValue > 10) {
        color = '#9c27b0'; // Extreme (11+)
    }
    
    uvIndexEl.style.color = color;
    uvIndexEl.style.textShadow = `0 0 8px ${color}`;
}

// Update thermometer visualization
function updateThermometer(temp) {
    const height = Math.min(100, Math.max(0, (temp / 50) * 100));
    thermometerEl.style.height = `${height}%`;
    
    // Change color based on temperature
    if (temp < 10) {
        thermometerEl.style.background = '#42a5f5'; // Cold blue
    } else if (temp < 25) {
        thermometerEl.style.background = '#4caf50'; // Pleasant green
    } else if (temp < 35) {
        thermometerEl.style.background = '#ff9800'; // Warm orange
    } else {
        thermometerEl.style.background = '#f44336'; // Hot red
    }
}

// Update sun times display
function updateSunTimes(sunriseTimestamp, sunsetTimestamp) {
    if (!sunriseTimestamp || !sunsetTimestamp) return;
    
    const sunrise = new Date(sunriseTimestamp * 1000);
    const sunset = new Date(sunsetTimestamp * 1000);
    
    const timeOptions = { 
        hour: '2-digit', 
        minute: '2-digit', 
        hour12: true,
        timeZone: 'Asia/Kolkata'
    };
    
    sunriseEl.textContent = sunrise.toLocaleTimeString('en-IN', timeOptions);
    sunsetEl.textContent = sunset.toLocaleTimeString('en-IN', timeOptions);
    
    // Update sun position
    updateSunPosition(sunrise, sunset);
}

// Update sun position
function updateSunPosition(sunrise, sunset) {
    const now = new Date();
    const nowTime = now.getTime();
    const sunriseTime = sunrise.getTime();
    const sunsetTime = sunset.getTime();
    
    const sun = document.getElementById('sun');
    
    if (nowTime < sunriseTime || nowTime > sunsetTime) {
        sun.style.opacity = '0';
        return;
    }
    
    sun.style.opacity = '1';
    
    const totalDaylight = sunsetTime - sunriseTime;
    const elapsedTime = nowTime - sunriseTime;
    let progress = elapsedTime / totalDaylight;
    progress = Math.max(0, Math.min(progress, 1));
    
    const radius = 40;
    const centerX = 50;
    const centerY = 50;
    const angle = progress * Math.PI;
    const sunX = centerX + radius * Math.cos(angle);
    const sunY = centerY - radius * Math.sin(angle);
    
    sun.style.left = `calc(${sunX}% - 12.5px)`;
    sun.style.top = `calc(${sunY}% - 12.5px)`;
    
    if (progress < 0.25 || progress > 0.75) {
        sun.style.background = '#ff9900';
        sun.style.boxShadow = '0 0 30px #ff9900';
    } else {
        sun.style.background = '#ffcc00';
        sun.style.boxShadow = '0 0 40px #ffcc00';
    }
}

// Initialize temperature chart
function initTemperatureChart() {
    const ctx = document.getElementById('temperatureChart').getContext('2d');
    
    temperatureChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: Array(24).fill().map((_, i) => `${i}:00`),
            datasets: [{
                label: 'Temperature (°C)',
                data: Array(24).fill(null),
                borderColor: '#ffcc00',
                backgroundColor: 'rgba(255, 204, 0, 0.1)',
                borderWidth: 2,
                tension: 0.3,
                fill: true,
                pointBackgroundColor: '#ffcc00',
                pointRadius: 3,
                pointHoverRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)',
                        drawBorder: false
                    },
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.7)',
                        font: {
                            size: 10
                        }
                    }
                },
                x: {
                    grid: {
                        display: false,
                        drawBorder: false
                    },
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.7)',
                        font: {
                            size: 10
                        },
                        maxRotation: 0,
                        autoSkip: true,
                        maxTicksLimit: 6
                    }
                }
            },
            elements: {
                line: {
                    tension: 0.4
                }
            }
        }
    });
}

// Update temperature chart with data
function updateTemperatureChartWithData(data) {
    if (!temperatureChart) return;
    
    // Generate historical data based on current temperature
    const historicalData = generateHistoricalData(data.temperature);
    temperatureChart.data.datasets[0].data = historicalData;
    
    const now = new Date();
    temperatureChart.data.labels = historicalData.map((_, i) => {
        const d = new Date(now);
        d.setHours(now.getHours() - (historicalData.length - 1 - i));
        return d.getHours() + ':00';
    });
    
    temperatureChart.update();
}

// Generate historical temperature data
function generateHistoricalData(currentTemp) {
    const data = [];
    const now = new Date();
    
    for (let i = 23; i >= 0; i--) {
        const hour = (now.getHours() - i + 24) % 24;
        // Simulate temperature variation throughout the day
        const variation = Math.sin((hour - 6) * Math.PI / 12) * 8; // Peak at 2 PM
        const temp = currentTemp + variation + (Math.random() * 2 - 1);
        data.push(Math.max(10, Math.min(45, temp))); // Clamp between 10-45°C
    }
    
    return data;
}

// Moon Phase Calculator
function calculateMoonPhase(date) {
    const referenceDate = new Date('2000-01-06T18:14:00Z');
    const lunarCycle = 29.53058867 * 24 * 60 * 60 * 1000;
    const diff = date - referenceDate;
    const phase = (diff % lunarCycle) / lunarCycle;
    const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;

    const phases = [
        { icon: '🌑', name: 'New Moon', min: 0.00, max: 0.02 },
        { icon: '🌒', name: 'Waxing Crescent (Early)', min: 0.02, max: 0.07 },
        { icon: '🌒', name: 'Waxing Crescent (Mid)', min: 0.07, max: 0.125 },
        { icon: '🌒', name: 'Waxing Crescent (Late)', min: 0.125, max: 0.175 },
        { icon: '🌓', name: 'First Quarter', min: 0.175, max: 0.25 },
        { icon: '🌔', name: 'Waxing Gibbous (Early)', min: 0.25, max: 0.325 },
        { icon: '🌔', name: 'Waxing Gibbous (Mid)', min: 0.325, max: 0.375 },
        { icon: '🌔', name: 'Waxing Gibbous (Late)', min: 0.375, max: 0.425 },
        { icon: '🌕', name: 'Full Moon', min: 0.425, max: 0.52 },
        { icon: '🌖', name: 'Waning Gibbous (Early)', min: 0.52, max: 0.575 },
        { icon: '🌖', name: 'Waning Gibbous (Mid)', min: 0.575, max: 0.625 },
        { icon: '🌖', name: 'Waning Gibbous (Late)', min: 0.625, max: 0.675 },
        { icon: '🌗', name: 'Last Quarter', min: 0.675, max: 0.75 },
        { icon: '🌘', name: 'Waning Crescent (Early)', min: 0.75, max: 0.825 },
        { icon: '🌘', name: 'Waning Crescent (Mid)', min: 0.825, max: 0.875 },
        { icon: '🌘', name: 'Waning Crescent (Late)', min: 0.875, max: 0.925 },
        { icon: '🌑', name: 'New Moon', min: 0.925, max: 1.00 }
    ];

    const currentPhase = phases.find(p => phase >= p.min && phase < p.max) || { icon: '🌑', name: 'New Moon' };
    return {
        icon: currentPhase.icon,
        name: currentPhase.name,
        illumination: (illumination * 100).toFixed(1)
    };
}

function updateMoonPhase() {
    const date = new Date();
    const moonData = calculateMoonPhase(date);
    document.getElementById('moon-phase-icon').textContent = moonData.icon;
    document.getElementById('moon-phase-details').textContent = moonData.name;
    document.getElementById('moon-illumination').textContent = `${moonData.illumination}% illuminated`;
}

// Sample data for fallback
function getSampleData() {
    const now = new Date();
    const hour = now.getHours();
    
    return {
        temperature: 25.0 + 8 * Math.sin((hour - 6) * Math.PI / 12),
        highTemp: 32.0,
        lowTemp: 20.0,
        humidity: 60 + 20 * Math.sin(hour * Math.PI / 12),
        pressure: 1013,
        uvIndex: calculateUVIndexFromTime(),
        pm25: 35,
        pm10: 55,
        coLevel: 0.5,
        windSpeed: (5 + Math.sin(hour * Math.PI / 12) * 3).toFixed(1),
        windGust: (7 + Math.sin(hour * Math.PI / 12) * 4).toFixed(1),
        windDirection: Math.round(Math.random() * 360),
        rainfall: (Math.random() * 2).toFixed(1),
        aqi: calculateAQI(35, 55),
        sunrise: getDefaultSunTime('sunrise'),
        sunset: getDefaultSunTime('sunset')
    };
}

// Initialize everything
function init() {
    console.log('Initializing weather dashboard...');
    
    // Start time display
    displayDateTime();
    setInterval(displayDateTime, 1000);
    
    // Initialize celestial data
    updateMoonPhase();
    setInterval(updateMoonPhase, 3600000); // Update moon phase hourly
    
    // Initialize temperature chart
    initTemperatureChart();
    
    // Fetch initial weather data
    fetchAllWeatherData();
    setInterval(fetchAllWeatherData, 300000); // Update every 5 minutes
    
    // Update sun position continuously
    setInterval(() => {
        if (weatherDataCache.openWeatherData?.sunrise && weatherDataCache.openWeatherData?.sunset) {
            const sunrise = new Date(weatherDataCache.openWeatherData.sunrise * 1000);
            const sunset = new Date(weatherDataCache.openWeatherData.sunset * 1000);
            updateSunPosition(sunrise, sunset);
        }
    }, 60000);
}

// Add these new DOM elements at the top with others
const taskbarTimeEl = document.getElementById('taskbar-time');
const feelsTempEl = document.getElementById('feels-temp');
const tempRangeFillEl = document.getElementById('temp-range-fill');
const detailHighEl = document.getElementById('detail-high');
const detailLowEl = document.getElementById('detail-low');
const daylightEl = document.getElementById('daylight');
const windStatusTextEl = document.getElementById('wind-status-text');
const uvLevelEl = document.getElementById('uv-level');
const aqiStatusEl = document.getElementById('aqi-status');
const rainIntensityEl = document.getElementById('rain-intensity');
const rainAnimationEl = document.getElementById('rain-animation');
const humidityBarEl = document.getElementById('humidity-bar');
const pressureGaugeEl = document.getElementById('pressure-gauge');
const lastUpdatedEl = document.getElementById('last-updated');
const coDotEl = document.querySelector('.co-dot');
const pm25FillEl = document.querySelector('.pm25-fill');
const pm10FillEl = document.querySelector('.pm10-fill');

// Add taskbar time display function
function updateTaskbarTime() {
    const now = new Date();
    const timeOptions = { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
    };
    taskbarTimeEl.textContent = now.toLocaleTimeString('en-IN', timeOptions);
}

// Update the updateWeatherDisplay function to include new elements
function updateWeatherDisplay(data) {
    console.log('Updating display with data:', data);
    
    // Temperature
    const currentTemp = parseFloat(data.temperature);
    currentTempEl.textContent = `${currentTemp.toFixed(1)}°C`;
    highTempEl.textContent = `${parseFloat(data.highTemp).toFixed(1)}°C`;
    lowTempEl.textContent = `${parseFloat(data.lowTemp).toFixed(1)}C`;
    
    // Update detailed temps
    detailHighEl.textContent = `${parseFloat(data.highTemp).toFixed(1)}°C`;
    detailLowEl.textContent = `${parseFloat(data.lowTemp).toFixed(1)}°C`;
    
    // Calculate feels like temperature (simplified)
    const feelsLike = currentTemp + (data.humidity / 100 * 2) - (data.windSpeed / 10);
    feelsTempEl.textContent = `${feelsLike.toFixed(1)}°C`;
    
    // Update temperature range indicator
    const lowTemp = parseFloat(data.lowTemp);
    const highTemp = parseFloat(data.highTemp);
    const range = highTemp - lowTemp;
    const position = ((currentTemp - lowTemp) / range) * 100;
    tempRangeFillEl.style.width = `${Math.min(100, Math.max(0, position))}%`;
    
    // Update humidity bar
    const humidity = parseFloat(data.humidity);
    humidityBarEl.style.width = `${humidity}%`;
    
    // Update pressure gauge
    const pressure = parseFloat(data.pressure);
    const pressurePercent = ((pressure - 970) / 60) * 100; // Normalize between 970-1030
    pressureGaugeEl.style.width = `${Math.min(100, Math.max(0, pressurePercent))}%`;
    
    // Other metrics
    humidityEl.textContent = `${humidity.toFixed(0)}%`;
    pressureEl.textContent = `${pressure.toFixed(0)} hPa`;
    
    // UV Index
    const uvIndex = parseFloat(data.uvIndex);
    uvIndexEl.textContent = uvIndex.toFixed(1);
    updateUVLevel(uvIndex);
    
    // Air Quality
    const aqi = parseFloat(data.aqi);
    aqiEl.textContent = aqi.toFixed(0);
    updateAQIStatus(aqi);
    
    // Air pollutants
    coLevelEl.textContent = `${parseFloat(data.coLevel).toFixed(2)} ppm`;
    pm25El.textContent = `${parseFloat(data.pm25).toFixed(1)} µg/m³`;
    pm10El.textContent = `${parseFloat(data.pm10).toFixed(1)} µg/m³`;
    
    // Update pollutant indicators
    updatePollutantIndicators(data.coLevel, data.pm25, data.pm10);
    
    // Rainfall
    const rainfall = parseFloat(data.rainfall);
    currentRainfallEl.textContent = `${rainfall.toFixed(1)} mm`;
    updateRainIntensity(rainfall);
    
    // Wind data
    const windSpeed = parseFloat(data.windSpeed);
    const windGust = parseFloat(data.windGust);
    const windDegrees = parseFloat(data.windDirection);
    
    windSpeedEl.textContent = `${windSpeed.toFixed(1)} km/h`;
    windGustEl.textContent = `${windGust.toFixed(1)} km/h`;
    compassWindSpeedEl.textContent = windSpeed.toFixed(0);
    
    // Update wind status text
    if (windSpeed < 5) windStatusTextEl.textContent = 'Calm';
    else if (windSpeed < 15) windStatusTextEl.textContent = 'Light';
    else if (windSpeed < 30) windStatusTextEl.textContent = 'Moderate';
    else if (windSpeed < 50) windStatusTextEl.textContent = 'Strong';
    else windStatusTextEl.textContent = 'Very Strong';
    
    // Convert wind direction
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                       'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(windDegrees / 22.5) % 16;
    const compassDir = directions[index];
    
    windDirectionEl.textContent = `${compassDir} ${Math.round(windDegrees)}°`;
    needleEl.style.transform = `translate(-50%, -100%) rotate(${windDegrees}deg)`;
    
    // Update sun times and daylight
    updateSunTimes(data.sunrise, data.sunset);
    
    // Update last updated time
    lastUpdatedEl.textContent = new Date().toLocaleTimeString('en-IN', {timeZone: 'Asia/Kolkata'});
}

// New helper functions
function updateUVLevel(uvIndex) {
    if (uvIndex <= 2) {
        uvLevelEl.textContent = 'Low';
        uvLevelEl.style.background = '#51cf66';
    } else if (uvIndex <= 5) {
        uvLevelEl.textContent = 'Moderate';
        uvLevelEl.style.background = '#ffd43b';
    } else if (uvIndex <= 7) {
        uvLevelEl.textContent = 'High';
        uvLevelEl.style.background = '#ff922b';
    } else if (uvIndex <= 10) {
        uvLevelEl.textContent = 'Very High';
        uvLevelEl.style.background = '#ff6b6b';
    } else {
        uvLevelEl.textContent = 'Extreme';
        uvLevelEl.style.background = '#9775fa';
    }
}

function updateAQIStatus(aqi) {
    if (aqi <= 50) {
        aqiStatusEl.textContent = 'Good';
        aqiStatusEl.style.background = '#51cf66';
    } else if (aqi <= 100) {
        aqiStatusEl.textContent = 'Satisfactory';
        aqiStatusEl.style.background = '#ffd43b';
    } else if (aqi <= 200) {
        aqiStatusEl.textContent = 'Moderate';
        aqiStatusEl.style.background = '#ff922b';
    } else if (aqi <= 300) {
        aqiStatusEl.textContent = 'Poor';
        aqiStatusEl.style.background = '#ff6b6b';
    } else if (aqi <= 400) {
        aqiStatusEl.textContent = 'Very Poor';
        aqiStatusEl.style.background = '#9775fa';
    } else {
        aqiStatusEl.textContent = 'Severe';
        aqiStatusEl.style.background = '#212529';
    }
}

function updateRainIntensity(rainfall) {
    if (rainfall === 0) {
        rainIntensityEl.textContent = 'None';
        rainAnimationEl.style.animation = 'none';
        rainAnimationEl.style.opacity = '0';
    } else if (rainfall <= 2) {
        rainIntensityEl.textContent = 'Light';
        rainAnimationEl.style.animationDuration = '2s';
        rainAnimationEl.style.opacity = '0.4';
    } else if (rainfall <= 10) {
        rainIntensityEl.textContent = 'Moderate';
        rainAnimationEl.style.animationDuration = '1s';
        rainAnimationEl.style.opacity = '0.7';
    } else {
        rainIntensityEl.textContent = 'Heavy';
        rainAnimationEl.style.animationDuration = '0.5s';
        rainAnimationEl.style.opacity = '0.9';
    }
}

function updatePollutantIndicators(co, pm25, pm10) {
    // CO indicator
    if (co < 1) {
        coDotEl.className = 'co-dot safe';
        coDotEl.nextElementSibling.textContent = 'Safe';
    } else if (co < 2) {
        coDotEl.className = 'co-dot moderate';
        coDotEl.nextElementSibling.textContent = 'Moderate';
    } else {
        coDotEl.className = 'co-dot danger';
        coDotEl.nextElementSibling.textContent = 'High';
    }
    
    // PM2.5 indicator (based on Indian standards)
    const pm25Value = parseFloat(pm25);
    pm25FillEl.style.width = `${Math.min(100, (pm25Value / 250) * 100)}%`;
    
    // PM10 indicator (based on Indian standards)
    const pm10Value = parseFloat(pm10);
    pm10FillEl.style.width = `${Math.min(100, (pm10Value / 430) * 100)}%`;
}

// Update sun times function to include daylight calculation
function updateSunTimes(sunriseTimestamp, sunsetTimestamp) {
    if (!sunriseTimestamp || !sunsetTimestamp) return;
    
    const sunrise = new Date(sunriseTimestamp * 1000);
    const sunset = new Date(sunsetTimestamp * 1000);
    
    const timeOptions = { 
        hour: '2-digit', 
        minute: '2-digit', 
        hour12: true,
        timeZone: 'Asia/Kolkata'
    };
    
    sunriseEl.textContent = sunrise.toLocaleTimeString('en-IN', timeOptions);
    sunsetEl.textContent = sunset.toLocaleTimeString('en-IN', timeOptions);
    
    // Calculate daylight duration
    const daylightMs = sunset - sunrise;
    const daylightHours = Math.floor(daylightMs / (1000 * 60 * 60));
    const daylightMinutes = Math.floor((daylightMs % (1000 * 60 * 60)) / (1000 * 60));
    daylightEl.textContent = `${daylightHours}h ${daylightMinutes}m`;
    
    // Update sun position
    updateSunPosition(sunrise, sunset);
}

// Initialize everything - add taskbar time update
function init() {
    console.log('Initializing weather dashboard...');
    
    // Start time displays
    displayDateTime();
    updateTaskbarTime();
    setInterval(displayDateTime, 1000);
    setInterval(updateTaskbarTime, 60000);
    
    // Initialize celestial data
    updateMoonPhase();
    setInterval(updateMoonPhase, 3600000);
    
    // Initialize temperature chart
    initTemperatureChart();
    
    // Fetch initial weather data
    fetchAllWeatherData();
    setInterval(fetchAllWeatherData, 300000);
    
    // Update sun position continuously
    setInterval(() => {
        if (weatherDataCache.openWeatherData?.sunrise && weatherDataCache.openWeatherData?.sunset) {
            const sunrise = new Date(weatherDataCache.openWeatherData.sunrise * 1000);
            const sunset = new Date(weatherDataCache.openWeatherData.sunset * 1000);
            updateSunPosition(sunrise, sunset);
        }
    }, 60000);
}

// Keep the rest of your existing script.js code the same from the previous version
// Only add the new functions above and update the init function

// Start the application
window.onload = init;