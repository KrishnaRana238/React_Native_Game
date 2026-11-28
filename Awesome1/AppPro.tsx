import React, { JSX } from 'react'
import {
    View, Text,
    StyleSheet, useColorScheme, SafeAreaView
} from 'react-native'

function AppPro() : JSX.Element {
    const isDarkMode = useColorScheme() === 'dark' 
  return (
    <View style = {styles.container}>
        <Text style = {isDarkMode ? styles.whiteText : styles.darkText}>
            Welcome to React Native
        </Text>
    </View>
  )
}
const styles = StyleSheet.create({
    container: {
        flex : 1,
        alignItems: 'center',

    },
    whiteText:{
        color : '#FFFFFF'
    },
    darkText:{
        color: '#000000'
    }
})

export default AppPro
