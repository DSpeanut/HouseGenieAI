import http.client
import json

class RightmovePropertySearch:
    def __init__(self):
        self.conn = http.client.HTTPSConnection("uk-real-estate-rightmove.p.rapidapi.com")
        self.headers = {
            'x-rapidapi-key': "2ed4cfa270msh6f43c3ca18dbca2p12e376jsn0a11a9c71af3",
            'x-rapidapi-host': "uk-real-estate-rightmove.p.rapidapi.com"
        }
        
    def get_location_identifier(self, postcode):
        """Get location identifier for a given postcode"""
        try:
            # Remove spaces from postcode for the API request
            formatted_postcode = postcode.replace(" ", "")
            self.conn.request("GET", f"/auto-complete?location={formatted_postcode}", headers=self.headers)
            res = self.conn.getresponse()
            data = res.read()
            
            json_data = json.loads(data.decode('utf-8'))
            
            if json_data['data'] and len(json_data['data']) > 0:
                return json_data['data'][0]['locationIdentifier']
            return None
        except Exception as e:
            print(f"Error getting location identifier: {str(e)}")
            return None
            
    def get_property_data(self, postcode, search_radius=0.5, added_to_site=14):
        """Get property data for a given postcode and search radius"""
        try:
            # First get the location identifier
            location_identifier = self.get_location_identifier(postcode)
            if not location_identifier:
                return None
                
            # Then get property data
            self.conn.request("GET", 
                f"/buy/property-for-sale?identifier={location_identifier}&sort_by=NewestListed&search_radius={search_radius}&added_to_site={added_to_site}", 
                headers=self.headers)
            
            res = self.conn.getresponse()
            property_sale_data = res.read()
            property_sales_json_data = json.loads(property_sale_data.decode('utf-8'))
            
            # Process the property data
            properties = []
            
            if property_sales_json_data['data'] and len(property_sales_json_data['data']) > 0:
                for property_data in property_sales_json_data['data']:
                    property_info = {
                        'price': property_data['price']['amount'],
                        'bedrooms': property_data['bedrooms'],
                        'bathrooms': property_data['bathrooms'],
                        'property_type': property_data['propertySubType']
                    }
                    properties.append(property_info)
                    
            return properties
        except Exception as e:
            print(f"Error getting property data: {str(e)}")
            return None

# Example usage:
if __name__ == "__main__":
    # Create an instance of the property search
    property_search = RightmovePropertySearch()
    
    # Example search
    postcode = "BR1 5NL"  # This can be user input
    search_radius = 0.5   # This can be user input
    
    # Get property data
    properties = property_search.get_property_data(postcode, search_radius)
    
    if properties:
        print("\nProperty Information:")
        for i, property_info in enumerate(properties, 1):
            print(f"\nProperty {i}:")
            for key, value in property_info.items():
                print(f"{key.replace('_', ' ').title()}: {value}")
    else:
        print("No property data found")