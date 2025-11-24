"""
Name:       Rafael Fishman
CS230:      Section 8
Data:       Shipwreck Database
URL:        Link to your web application on Streamlit Cloud (if posted)

Description:

This program uses streamlit to help users analyze data about shipwrecks from
the NJ Maritime Museum’s Shipwreck Data Base. It uses maps, line charts, pie
charts, bar charts, sliders, pivot tables, and filters to let users go through
the data interactively, allowing an easier comprehension and analysis. Users can
analyze many variables like location, year, cause, and more, either independently
or correlated with another variables.

"""
import pandas as pd
import matplotlib.pyplot as plt
from pathlib import Path
import string
import streamlit as st
import pydeck as pdk

#Title and header
st.title("Shipwreck Database")
st.header("Analyze the Top Causes of Shipwrecks")

#Function to add header image
def display_image(image):
    p = Path(image)
    if p.exists():
        st.image(str(p), use_container_width=True) #Reads image as string, width of the site
    else:
        st.write("Image Not Found")

display_image("Header.jpg")

#Open and read file
file_name = "Shipwreck Database 120924 SR.xlsx - Sheet1.csv"
df = pd.read_csv(file_name)

#Shipwreck Map
def shipwreck_map(df):
    st.subheader("Shipwreck Map")

    #creates a copy to be modified only in this function, not in the original dataframe
    df = df.copy()

    #List comprehension makes all the columns in the file uppercase and removes blank spaces.
    df.columns = [categories.strip().upper() for categories in df.columns]

    if "LATITUDE" not in df.columns or "LONGITUDE" not in df.columns:
        st.error("CSV does not contain latitude and longitude columns")
        st.stop()

    else:
        #pd.to_numeric changes values to numbers,
        #errors="coerce", make values that can't be converted to numbers NaN and not return an error
        df["LATITUDE"] = pd.to_numeric(df["LATITUDE"], errors="coerce")
        df["LONGITUDE"] = pd.to_numeric(df["LONGITUDE"], errors="coerce")

        #df.dropna removes rows where Lat or Lon is not a number from a subset
        df_map = df.dropna(subset=["LATITUDE", "LONGITUDE"]).copy()

        #creates the text when hovering over a dot in the map
        df_map["tooltip"] = (
                "Ship: " + df_map["SHIPS NAME"].astype(str) +
                "\nOwner: " + df_map["SHIPS OWNER"].astype(str) +
                "\nYear: " + df_map["YEAR"].astype(str) +
                "\nCause: " + df_map["CAUSE OF LOSS"].astype(str)
        )

        st.metric("Complete Map of Shipwrecks", len(df_map))

        layer = pdk.Layer( #each red dot is a shipwreck
            "ScatterplotLayer",
            data=df_map, #uses the data frame to place the dots on the map
            get_position='[LONGITUDE, LATITUDE]', #uses lon and lat for positioning
            get_radius=1000,  # radius in meters
            get_color='[200, 30, 0, 160]',  # RGBA, set colors of the dots
            pickable=True, #Allows hovering over dots
        )

        view_state = pdk.ViewState( #sets initial map position in the website
            latitude=df_map["LATITUDE"].mean(), #centeres the map in the avg lat and avg lon
            longitude=df_map["LONGITUDE"].mean(),
            zoom=5, #Initial zoom
            pitch=20 #Camera tilt
        )
        tooltip = {
            "text": "{tooltip}", #shows the text from tooltip
            "style": {"backgroundColor": "steelblue", "color": "white"} #style used
        }

        # Builds the map
        deck = pdk.Deck(
            layers=[layer],
            initial_view_state=view_state,
            tooltip=tooltip
        )

        st.pydeck_chart(deck) #displays the map
shipwreck_map(df)

#Bar Chart of shipwrecks by Cause of Loss
st.subheader("Total Shipwrecks by Cause of Loss")

cause_column = "CAUSE OF LOSS"

causes = [
    (
        (str(cause).strip().upper() if str(cause).strip() not in ["", "NAN", "NONE"] else "UNKNOWN")
        .replace("/", " ") #replaces a slash (/) with a space
        .split()[0] #Uses just the first word of the cause
        .strip(string.punctuation) #Removes punctuation
        .title() #Makes it title style
    )
    for cause in df[cause_column]
]
#Key = cause:
#Value = Count of causes
counts = {cause: causes.count(cause) for cause in set(causes)} #Dictionary Comprehension to count causes.

dfBarChart = pd.DataFrame(list(counts.items()), columns=["Cause of Loss", "Shipwrecks"]) #Creates a Dataframe from the count
dfBarChart = dfBarChart.sort_values("Shipwrecks", ascending=False) #sorting

st.bar_chart(dfBarChart.set_index("Cause of Loss"))

#Pie Chart of Vessel Type by Year after 1900

def vessel_type_by_year(df,vessel_type_column = "VESSEL TYPE", year_column = "YEAR"):
    df[year_column] = pd.to_numeric(df[year_column], errors="coerce")

    if year_column in df.columns:
        years_filtered_df = df[df[year_column] >= 1900].copy() #Adds the 1900 filter in a unique copy
    else:
        years_filtered_df = df.copy()

    lam = years_filtered_df[vessel_type_column].apply(
        lambda x: "Unknown" if str(x).strip().upper() in ["", "NAN", "NONE"]
        else str(x).strip().title())

    counts = lam.value_counts()
    return years_filtered_df, counts

years_filtered_df, counts = vessel_type_by_year(df)

st.subheader("Shipwrecks after 1900 by Vessel Type")
st.caption(f"Total wrecks after 1900: {len(years_filtered_df)}")

N_TOP = 10   #shows the 10 vessel types with most shipwrecks
if len(counts) > N_TOP:
    top = counts.head(N_TOP) #Uses the top 10 vessel types
    other_types = pd.Series({"Other": counts.iloc[N_TOP:].sum()}) #adds all other vessel types
    counts_plot = pd.concat([top, other_types]) #to concatenate and create the slices of the pie chart
else:
    counts_plot = counts

#Creates the chart itself
fig, ax = plt.subplots() #creates pie chart
ax.pie(counts_plot.values, labels=counts_plot.index, autopct="%1.1f%%") #fills the chart
ax.axis("equal") #Makes the chart a circle
st.pyplot(fig) #displays the pie chart in streamlit

#Shipwreck Annual Growth Rate after 1900 Pivot Table

def decade_column(df):
    df = df.copy()
    df["YEAR"] = pd.to_numeric(df["YEAR"], errors="coerce")
    df["DECADE"] = (df["YEAR"] // 10) * 10
    return df

st.subheader("Shipwrecks Growth Rate after 1900")

df["YEAR"] = pd.to_numeric(df["YEAR"], errors="coerce")
df = df[df["YEAR"] >= 1900]

#Counts shipwreck per year, returning a dataframe
pivot = df.groupby("YEAR").size().rename("Shipwrecks").to_frame()
pivot = pivot.sort_index() #Sorts by year

#creates a list out of shipwreck count to calculate growth rate manually
shipwrecks = pivot["Shipwrecks"].tolist()
growth_rates = [0] #Starts with 0, no previous year to compare with

#loops through each year calculating the growth rate based on the previous year
for i in range(1, len(shipwrecks)):
    growth = ((shipwrecks[i] - shipwrecks[i - 1]) / shipwrecks[i - 1]) * 100
    growth_rates.append(growth) #adds the result to the growth rate list.

pivot["Growth Rate (%)"] = growth_rates
pivot["Growth Rate (%)"] = pivot["Growth Rate (%)"].round(2)

st.dataframe(pivot)

#Gorwth rate by decade after 1900 Line Chart
st.subheader("Shipwrecks Growth Rate by Decade after 1900 ")

dfDecade = decade_column(df) #Adds new "decade" column in the dataframe
pivot_decade = (
    dfDecade
    .dropna(subset=["DECADE"]) #removes rows without Year
    .groupby("DECADE") #Groups by decade
    .size() #shipwreck by decade
    .rename("Shipwrecks")
    .to_frame() # Converts to DataFrame
    .sort_index()
)

shipwreck_decade = pivot_decade["Shipwrecks"].values #creates a list
growth_decade = [0] #Starts with 0, no previous decade to compare with
for i in range(1, len(shipwreck_decade)):
    growth_rate_decades = ((shipwreck_decade[i] - shipwreck_decade[i - 1]) /shipwreck_decade[i - 1]) * 100
    growth_decade.append(growth_rate_decades)

#Adds the growth rate to the pivot table
pivot_decade["Growth Rate (%)"] = pd.Series(growth_decade, index=pivot_decade.index).round(2)
st.line_chart(pivot_decade["Growth Rate (%)"]) #plots the table as a line chart

#Shipwrecks by year slider
st.subheader("View Shipwrecks by Year")

df["YEAR"] = pd.to_numeric(df["YEAR"], errors="coerce") #makes sure YEAR is numeric
df = df.dropna(subset=["YEAR"]) #Removes if not numeric

#Finds latest and most recent shipwreck years in integers
y_min, y_max = int(df["YEAR"].min()), int(df["YEAR"].max())

#creates a slider
selected_year = st.slider(
    "Select a Year:",
    min_value=y_min, #where slider begins
    max_value=y_max, #where slider ends
    value=y_min, #initial slider positions in min year
    step=1 #moves through years one by one
)

#filters data for the selected year
df_year = df[df["YEAR"] == selected_year]

#columns shown after selecting a year
columns_to_show = ["SHIPS NAME", "SHIPS OWNER", "VESSEL TYPE", "LOCATION LOST", "CAUSE OF LOSS"]
#checks if column exists in the dataframe and then shows it
columns_to_show = [column for column in columns_to_show if column in df_year.columns]

#shows the results
st.caption(f"Shipwrecks in {selected_year}")
if not df_year.empty:
    st.dataframe(df_year[columns_to_show])
    st.metric("Total Shipwrecks", len(df_year))
else:
    st.warning(f"No shipwreck data found for {selected_year}.")

#Dropdown list to filter shipwreck by location
def filter_location(df):
    st.subheader("Filter the Location of Shipwrecks")

    df = df.copy() #creates a copy of the data frame
    df.columns = [c.strip().upper() for c in df.columns] #removes blank spaces and turns to uppercase

    #If location lost doesn't exist prints location lost not found
    if "LOCATION LOST" not in df.columns:
        st.error("LOCATION LOST column not found.")
        return

    #replaces unkown values with "unknown"
    df["LOCATION LOST"] = df["LOCATION LOST"].fillna("Unknown")

    #List of locations to be used in the dropdown list
    locations = sorted(df["LOCATION LOST"].unique())

    #creates the dropdown list in streamlit
    selected_location = st.selectbox(
        "Select a Location:",
        options=["All Locations"] + locations, #first option in the list is all locations, then the rest
        index=0 #predetermined location is all location
    )
    #uses the filter
    if selected_location != "All Locations":
        df_filtered = df[df["LOCATION LOST"] == selected_location]
    else:
        df_filtered = df

    columns_to_show = ["SHIPS NAME", "SHIPS OWNER", "VESSEL TYPE",
                       "LOCATION LOST", "YEAR", "CAUSE OF LOSS"]

    columns_to_show = [c for c in columns_to_show if c in df.columns] #check columns exist

    st.metric("Total Shipwrecks", len(df_filtered)) #total shipwrecks in selected location
    st.dataframe(df_filtered[columns_to_show]) #shows a table with columns to show
filter_location(df)